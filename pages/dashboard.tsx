// File: /pages/dashboard.tsx
import React, { useState, useMemo } from 'react';
import { Plus, Folder, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/button';
import { CreateProjectModal } from '../components/modals/CreateProjectModal';
import { SkeletonCard } from '../components/ui/SkeletonCard';
import { ProjectCard } from '../components/cards/ProjectCard';
import { useProjects } from '../hooks/useProjects';
import type { Project } from '../lib/types';
import { SKELETON_LINES_PER_CARD } from '../lib/constants/project';

const LoadingState: React.FC = () => (
  <section role="status">
    <span className="sr-only">Loading projects…</span>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: 6 }).map((_, index) => (
        <SkeletonCard key={index} lines={SKELETON_LINES_PER_CARD} />
      ))}
    </div>
  </section>
);

const EmptyState: React.FC<{ onCreateClick: () => void }> = ({ onCreateClick }) => (
  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-12 text-center">
    <Folder className="w-16 h-16 text-gray-400 dark:text-gray-500 mx-auto mb-4" aria-hidden="true" />
    <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">No projects yet</h2>
    <p className="text-gray-600 dark:text-gray-400 mb-6">
      Create your first research canvas to get started!
    </p>
    <Button onClick={onCreateClick} size="default">
      <Plus className="w-5 h-5 mr-2" aria-hidden="true" />
      Create New Project
    </Button>
  </div>
);

const ErrorState: React.FC<{ error: string; onRetry: () => void; isRetrying?: boolean }> = ({ error, onRetry, isRetrying = false }) => (
  <div className="bg-white dark:bg-gray-800 rounded-lg border border-red-200 dark:border-red-800 p-6">
    <div className="flex items-start">
      <AlertCircle 
        className="w-6 h-6 text-red-500 dark:text-red-400 mr-3 flex-shrink-0 mt-0.5" 
        aria-hidden="true" 
      />
      <div className="flex-1">
        <p className="text-red-700 dark:text-red-400">{error}</p>
        <Button
          onClick={onRetry}
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={isRetrying}
          aria-disabled={isRetrying}
          aria-label="Try again to load projects"
        >
          <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" />
          Try Again
        </Button>
      </div>
    </div>
  </div>
);

const Dashboard: React.FC = () => {
  const { 
    projects, 
    isLoading: loading, 
    error, 
    createProjectAsync, 
    refetch 
  } = useProjects();
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Sort projects by created_at descending
  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => 
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [projects]);

  const handleProjectCreated = async (project: Project) => {
    try {
      // Only pass the name to createProjectAsync
      await createProjectAsync({ name: project.name });
      setIsModalOpen(false);
    } catch (err) {
      // Error is handled by the hook
      console.error('Failed to create project:', err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900" lang="en">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <header className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Your Projects</h1>
          <Button 
            onClick={() => setIsModalOpen(true)}
            disabled={loading}
            aria-disabled={loading}
            size="default"
          >
            <Plus className="w-5 h-5 mr-2" aria-hidden="true" />
            New Project
          </Button>
        </header>

        <main aria-busy={loading} aria-live="polite">
          {/* Loading State */}
          {loading && <LoadingState />}

          {/* Error State */}
          {!loading && error && (
            <ErrorState error={error} onRetry={refetch} isRetrying={loading} />
          )}

          {/* Empty State */}
          {!loading && !error && projects.length === 0 && (
            <EmptyState onCreateClick={() => setIsModalOpen(true)} />
          )}

          {/* Projects Grid */}
          {!loading && !error && projects.length > 0 && (
            <div 
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
              role="list"
              aria-label="Projects"
            >
              {sortedProjects.map((project) => (
                <div key={project.id} role="listitem">
                  <ProjectCard project={project as Project} />
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Create Project Modal */}
        <CreateProjectModal
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
          onCreated={handleProjectCreated}
        />
      </div>
    </div>
  );
};

export default Dashboard;