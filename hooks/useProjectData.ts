// File: /hooks/useProjectData.ts

import useSWRImmutable from 'swr/immutable';
import { callApi, ApiClientError } from '@/lib/apiClient';
import { Project, ProjectNode, ProjectEdge } from '@/lib/types';

interface ProjectDataResponse {
  project: Project;
  nodes: ProjectNode[];
  edges: ProjectEdge[];
}

interface UseProjectDataReturn {
  project: Project | undefined;
  nodes: ProjectNode[] | undefined;
  edges: ProjectEdge[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
}

export const useProjectData = (projectId: string | null): UseProjectDataReturn => {
  const { data, error } = useSWRImmutable<ProjectDataResponse>(
    projectId ? `/api/projects/${projectId}` : null,
    async (url: string) => {
      try {
        // callApi directly returns the data, throws on error
        const response = await callApi<ProjectDataResponse>(url, 'GET');
        
        // Validate the response structure
        if (!response || typeof response !== 'object') {
          throw new Error('Invalid response format');
        }
        
        if (!response.project) {
          throw new Error('Project not found');
        }
        
        // Ensure arrays are present
        return {
          project: response.project,
          nodes: response.nodes || [],
          edges: response.edges || []
        };
      } catch (err) {
        // Handle ApiClientError specifically
        if (err instanceof ApiClientError) {
          throw new Error(err.message || 'Failed to fetch project data');
        }
        
        // Re-throw other errors
        throw err;
      }
    },
    {
      // SWR options for better performance
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false
    }
  );

  // useSWRImmutable doesn't expose isLoading, calculate it manually
  const isLoading = !data && !error && projectId !== null;

  return {
    project: data?.project,
    nodes: data?.nodes,
    edges: data?.edges,
    isLoading,
    error,
  };
};