// File: /hooks/useProjects.ts

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import { callApi, ApiClientError } from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/lib/constants/api';
import { CACHE_CONFIG, shouldRetryQuery, getRetryDelay } from '@/lib/constants/cacheConfig';
import { getUserFriendlyError } from '@/lib/utils/error';
import { logger } from '@/lib/utils/logger';
import { PROJECT_QUERY_KEYS } from '@/lib/constants/queryKeys';
import { getMessage } from '@/lib/constants/messages';

// Type definitions
/**
 * Represents a project entity in the system
 */
export interface ProjectEntity {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

/**
 * Input data required to create a new project
 */
export interface NewProjectInput {
  name: string;
}

/**
 * Response structure from the list projects API endpoint
 */
interface ProjectsResponse {
  projects: ProjectEntity[];
  total?: number; // For future pagination support
}

/**
 * Response structure from the create project API endpoint
 */
interface CreateProjectResponse {
  project: ProjectEntity;
}

/**
 * Simplified return type of the useProjects hook
 */
export interface UseProjectsResult {
  /** List of projects */
  projects: ProjectEntity[];
  /** Loading state for projects fetch */
  isLoading: boolean;
  /** Error message if projects fetch failed */
  error: string | null;
  /** Function to create a new project (fire and forget) */
  createProject: (input: NewProjectInput, signal?: AbortSignal) => void;
  /** Function to create a new project (async with result) */
  createProjectAsync: (input: NewProjectInput, signal?: AbortSignal) => Promise<ProjectEntity>;
  /** Loading state for project creation */
  isCreating: boolean;
  /** Error message if project creation failed */
  createError: string | null;
  /** Function to manually refetch projects */
  refetch: () => void;
}

/**
 * Advanced return type with raw query/mutation results
 */
export interface UseProjectsAdvancedResult extends UseProjectsResult {
  /** Raw query result for advanced use cases */
  queryResult: UseQueryResult<ProjectEntity[], ApiClientError>;
  /** Raw mutation result for advanced use cases */
  mutationResult: UseMutationResult<ProjectEntity, ApiClientError, CreateProjectVariables, CreateProjectContext>;
}

// Internal types
interface CreateProjectContext {
  previousProjects?: ProjectEntity[];
}

interface CreateProjectVariables {
  input: NewProjectInput;
  signal?: AbortSignal;
}

/**
 * Fetches all projects from the API with cancellation support
 */
async function fetchProjects(signal?: AbortSignal): Promise<ProjectEntity[]> {
  try {
    const response = await callApi<ProjectsResponse>(
      API_ENDPOINTS.listProjects,
      'GET',
      undefined,
      { signal } // Correctly pass signal in the config object
    );
    
    // Validate response structure
    if (!response || typeof response !== 'object') {
      throw new Error('Invalid response format from projects API');
    }
    
    // Ensure projects is an array
    const projects = Array.isArray(response.projects) ? response.projects : [];
    
    // Debug logging only in development
    if (process.env.NODE_ENV === 'development' && response.total !== undefined) {
      logger.debug('Projects API returned total count', { total: response.total });
    }
    
    return projects;
  } catch (error) {
    logger.error('Failed to fetch projects', { error });
    throw error;
  }
}

/**
 * Creates a new project via the API with cancellation support
 */
async function createProjectApi(
  input: NewProjectInput, 
  signal?: AbortSignal
): Promise<ProjectEntity> {
  try {
    const response = await callApi<CreateProjectResponse>(
      API_ENDPOINTS.createProject,
      'POST',
      input,
      { signal } // Correctly pass signal in the config object
    );
    
    // Validate response structure
    if (!response || typeof response !== 'object' || !response.project) {
      throw new Error('Invalid response: project not returned');
    }
    
    // Validate project entity structure
    const { project } = response;
    if (!project.id || !project.name || !project.created_at || !project.updated_at) {
      throw new Error('Invalid project entity structure in response');
    }
    
    logger.info('Project created successfully', { projectId: project.id });
    return project;
  } catch (error) {
    logger.error('Failed to create project', { error, input });
    throw error;
  }
}

/**
 * Custom hook for managing projects (simplified version)
 * 
 * @example
 * ```tsx
 * function ProjectList() {
 *   const { 
 *     projects, 
 *     isLoading, 
 *     error, 
 *     createProject, 
 *     createProjectAsync,
 *     isCreating, 
 *     createError 
 *   } = useProjects();
 *   
 *   if (isLoading) return <Spinner />;
 *   if (error) return <Alert type="error">{error}</Alert>;
 *   
 *   const handleCreate = async (name: string) => {
 *     try {
 *       await createProjectAsync({ name });
 *       toast.success('Project created!');
 *     } catch (err) {
 *       // Error is already in createError
 *     }
 *   };
 *   
 *   return (
 *     <>
 *       {createError && <Alert type="error">{createError}</Alert>}
 *       <ProjectForm onSubmit={handleCreate} disabled={isCreating} />
 *       {projects.map(project => <ProjectCard key={project.id} {...project} />)}
 *     </>
 *   );
 * }
 * ```
 */
export function useProjects(): UseProjectsResult {
  const queryClient = useQueryClient();
  
  // Fetch projects query
  const queryResult = useQuery<ProjectEntity[], ApiClientError>({
    queryKey: PROJECT_QUERY_KEYS.allProjectsList(),
    queryFn: ({ signal }) => fetchProjects(signal),
    staleTime: CACHE_CONFIG.PROJECTS_STALE_TIME,
    gcTime: CACHE_CONFIG.PROJECTS_GC_TIME,
    retry: shouldRetryQuery,
    retryDelay: getRetryDelay,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  
  const {
    data: projects = [],
    isLoading,
    error,
    refetch,
  } = queryResult;
  
  // Create project mutation
  const mutationResult = useMutation<
    ProjectEntity,
    ApiClientError,
    CreateProjectVariables,
    CreateProjectContext
  >({
    mutationFn: ({ input, signal }) => createProjectApi(input, signal),
    onMutate: async ({ input }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: PROJECT_QUERY_KEYS.allProjectsList() });
      
      // Snapshot the previous value
      const previousProjects = queryClient.getQueryData<ProjectEntity[]>(
        PROJECT_QUERY_KEYS.allProjectsList()
      );
      
      // Optimistically update
      if (previousProjects) {
        const optimisticProject: ProjectEntity = {
          id: `temp-${Date.now()}`,
          name: input.name,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        
        queryClient.setQueryData<ProjectEntity[]>(
          PROJECT_QUERY_KEYS.allProjectsList(),
          [optimisticProject, ...previousProjects]
        );
        
        if (process.env.NODE_ENV === 'development') {
          logger.debug('Optimistic update applied', { 
            projectName: input.name,
            tempId: optimisticProject.id 
          });
        }
      }
      
      return { previousProjects };
    },
    onError: (error, { input }, context) => {
      // Roll back on error
      if (context?.previousProjects) {
        queryClient.setQueryData(PROJECT_QUERY_KEYS.allProjectsList(), context.previousProjects);
        logger.warn('Rolled back optimistic update due to error', { 
          projectName: input.name,
          error 
        });
      }
      
      logger.error('Project creation failed', {
        error,
        projectName: input.name,
      });
    },
    onSuccess: (createdProject) => {
      logger.info('Project created successfully', {
        projectId: createdProject.id,
        projectName: createdProject.name,
      });
    },
    onSettled: () => {
      // Always refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: PROJECT_QUERY_KEYS.allProjectsList() });
    },
  });
  
  // Format error messages for UI
  const errorMessage = error 
    ? error instanceof ApiClientError 
      ? getUserFriendlyError(error)
      : getMessage('PROJECTS.LOAD_ERROR')
    : null;
    
  const createErrorMessage = mutationResult.error
    ? mutationResult.error instanceof ApiClientError
      ? getUserFriendlyError(mutationResult.error)
      : getMessage('PROJECTS.CREATE_ERROR')
    : null;
  
  // Helper functions with proper typing
  const createProject = (input: NewProjectInput, signal?: AbortSignal): void => {
    mutationResult.mutate({ input, signal });
  };
  
  const createProjectAsync = (input: NewProjectInput, signal?: AbortSignal): Promise<ProjectEntity> => {
    return mutationResult.mutateAsync({ input, signal });
  };
  
  return {
    projects,
    isLoading,
    error: errorMessage,
    createProject,
    createProjectAsync,
    isCreating: mutationResult.isPending,
    createError: createErrorMessage,
    refetch: () => { refetch(); },
  };
}

/**
 * Advanced version with raw query/mutation results
 * Use this only when you need access to advanced React Query features
 */
export function useProjectsAdvanced(): UseProjectsAdvancedResult {
  const baseResult = useProjects();
  const queryClient = useQueryClient();
  
  // Re-create query and mutation to get raw results
  const queryResult = useQuery<ProjectEntity[], ApiClientError>({
    queryKey: PROJECT_QUERY_KEYS.allProjectsList(),
    queryFn: ({ signal }) => fetchProjects(signal),
    staleTime: CACHE_CONFIG.PROJECTS_STALE_TIME,
    gcTime: CACHE_CONFIG.PROJECTS_GC_TIME,
    retry: shouldRetryQuery,
    retryDelay: getRetryDelay,
  });
  
  const mutationResult = useMutation<
    ProjectEntity,
    ApiClientError,
    CreateProjectVariables,
    CreateProjectContext
  >({
    mutationFn: ({ input, signal }) => createProjectApi(input, signal),
  });
  
  return {
    ...baseResult,
    queryResult,
    mutationResult,
  };
}

// Re-export for convenience when setting up React Query Provider
export { QueryClient, QueryClientProvider } from '@tanstack/react-query';