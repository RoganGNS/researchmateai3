// File: /lib/constants/queryKeys.ts

/**
 * Type-safe query key factory for React Query
 * Follows a hierarchical pattern for better organization and invalidation
 */

// Type definitions for query keys
export type ProjectsAllKey = readonly ['projects'];
export type ProjectsListKey = readonly ['projects', 'list'];
export type ProjectsFilteredListKey = readonly ['projects', 'list', { filters: Record<string, any> }];
export type ProjectDetailsKey = readonly ['projects', 'detail'];
export type ProjectDetailKey = readonly ['projects', 'detail', string];
export type ProjectNodesKey = readonly ['projects', 'detail', string, 'nodes'];
export type ProjectEdgesKey = readonly ['projects', 'detail', string, 'edges'];
export type ProjectStatsKey = readonly ['projects', 'detail', string, 'stats'];

export type ProjectQueryKey = 
  | ProjectsAllKey
  | ProjectsListKey
  | ProjectsFilteredListKey
  | ProjectDetailsKey
  | ProjectDetailKey
  | ProjectNodesKey
  | ProjectEdgesKey
  | ProjectStatsKey;

// Projects related queries
export const PROJECT_QUERY_KEYS = {
  /** Base key for all project-related queries */
  all: ['projects'] as ProjectsAllKey,
  
  /** All project lists (without filters) */
  allProjectsList: () => {
    assertValidQueryKey('allProjectsList');
    return [...PROJECT_QUERY_KEYS.all, 'list'] as ProjectsListKey;
  },
  
  /** Project list with specific filters */
  filteredProjectsList: (filters: Record<string, any>) => {
    assertValidQueryKey('filteredProjectsList', { filters });
    // Sort and clean filters for consistent cache key
    const sortedFilters = sortAndCleanObject(filters);
    return [...PROJECT_QUERY_KEYS.allProjectsList(), { filters: sortedFilters }] as ProjectsFilteredListKey;
  },
  
  /** Base key for all project details */
  allProjectDetails: () => {
    assertValidQueryKey('allProjectDetails');
    return [...PROJECT_QUERY_KEYS.all, 'detail'] as ProjectDetailsKey;
  },
  
  /** Specific project detail */
  projectDetail: (id: string) => {
    assertValidQueryKey('projectDetail', { id });
    return [...PROJECT_QUERY_KEYS.allProjectDetails(), id] as ProjectDetailKey;
  },
  
  /** Nodes for a specific project */
  projectNodes: (projectId: string) => {
    assertValidQueryKey('projectNodes', { projectId });
    return [...PROJECT_QUERY_KEYS.projectDetail(projectId), 'nodes'] as ProjectNodesKey;
  },
  
  /** Edges for a specific project */
  projectEdges: (projectId: string) => {
    assertValidQueryKey('projectEdges', { projectId });
    return [...PROJECT_QUERY_KEYS.projectDetail(projectId), 'edges'] as ProjectEdgesKey;
  },
  
  /** Project statistics/metrics */
  projectStats: (projectId: string) => {
    assertValidQueryKey('projectStats', { projectId });
    return [...PROJECT_QUERY_KEYS.projectDetail(projectId), 'stats'] as ProjectStatsKey;
  },
} as const;

// User related query key types
export type UsersAllKey = readonly ['users'];
export type UserCurrentKey = readonly ['users', 'current'];
export type UserProfileKey = readonly ['users', 'profile', string];
export type UserPreferencesKey = readonly ['users', 'current', 'preferences'];
export type UserNotificationsKey = readonly ['users', 'current', 'notifications'];

export type UserQueryKey = 
  | UsersAllKey
  | UserCurrentKey
  | UserProfileKey
  | UserPreferencesKey
  | UserNotificationsKey;

// User related queries
export const USER_QUERY_KEYS = {
  /** Base key for all user-related queries */
  all: ['users'] as UsersAllKey,
  
  /** Current logged-in user */
  current: () => {
    assertValidQueryKey('current');
    return [...USER_QUERY_KEYS.all, 'current'] as UserCurrentKey;
  },
  
  /** Specific user profile */
  profile: (id: string) => {
    assertValidQueryKey('profile', { id });
    return [...USER_QUERY_KEYS.all, 'profile', id] as UserProfileKey;
  },
  
  /** Current user preferences */
  preferences: () => {
    assertValidQueryKey('preferences');
    return [...USER_QUERY_KEYS.current(), 'preferences'] as UserPreferencesKey;
  },
  
  /** Current user notifications */
  notifications: () => {
    assertValidQueryKey('notifications');
    return [...USER_QUERY_KEYS.current(), 'notifications'] as UserNotificationsKey;
  },
} as const;

// Auth related query key types
export type AuthSessionKey = readonly ['auth', 'session'];
export type AuthPermissionsKey = readonly ['auth', 'permissions'];
export type AuthCsrfTokenKey = readonly ['auth', 'csrf'];

export type AuthQueryKey = 
  | AuthSessionKey
  | AuthPermissionsKey
  | AuthCsrfTokenKey;

// Auth related queries
export const AUTH_QUERY_KEYS = {
  /** Current session info */
  session: ['auth', 'session'] as AuthSessionKey,
  
  /** User permissions/roles */
  permissions: ['auth', 'permissions'] as AuthPermissionsKey,
  
  /** CSRF token */
  csrfToken: ['auth', 'csrf'] as AuthCsrfTokenKey,
} as const;

// Combined type for all query keys
export type QueryKey = ProjectQueryKey | UserQueryKey | AuthQueryKey;

// Combine all query keys for easy access
export const QUERY_KEYS = {
  projects: PROJECT_QUERY_KEYS,
  users: USER_QUERY_KEYS,
  auth: AUTH_QUERY_KEYS,
} as const;

/**
 * Validation helper for query key parameters
 */
function assertValidQueryKey(keyName: string, params?: Record<string, any>): void {
  if (process.env.NODE_ENV === 'production') return;
  
  if (params?.id !== undefined && (!params.id || typeof params.id !== 'string')) {
    console.warn(`Invalid ID parameter for ${keyName}: ${params.id}`);
  }
  
  if (params?.projectId !== undefined && (!params.projectId || typeof params.projectId !== 'string')) {
    console.warn(`Invalid projectId parameter for ${keyName}: ${params.projectId}`);
  }
  
  if (params?.filters !== undefined && (!params.filters || typeof params.filters !== 'object')) {
    console.warn(`Invalid filters parameter for ${keyName}: ${params.filters}`);
  }
}

/**
 * Sort and clean object for consistent cache keys
 */
function sortAndCleanObject(obj: Record<string, any>): Record<string, any> {
  const cleaned: Record<string, any> = {};
  
  // Sort keys alphabetically
  const sortedKeys = Object.keys(obj).sort();
  
  for (const key of sortedKeys) {
    const value = obj[key];
    
    // Skip undefined, null, and empty strings
    if (value === undefined || value === null || value === '') {
      continue;
    }
    
    // Recursively clean nested objects
    if (typeof value === 'object' && !Array.isArray(value)) {
      const cleanedNested = sortAndCleanObject(value);
      // Only include if not empty after cleaning
      if (Object.keys(cleanedNested).length > 0) {
        cleaned[key] = cleanedNested;
      }
    } else {
      cleaned[key] = value;
    }
  }
  
  return cleaned;
}