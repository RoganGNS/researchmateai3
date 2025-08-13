// File: /pages/canvas.tsx
// ============================================================================
// Canvas Selection Page
// ============================================================================

import React from 'react';
import { useRouter } from 'next/router';
import { Brain, Plus } from 'lucide-react';
import { useProjects } from '@/hooks/useProjects';

export default function CanvasPage() {
  const router = useRouter();
  const { projects, isLoading } = useProjects();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Research Canvas</h1>
        <p className="text-gray-600 mt-2">Select a project to open its canvas</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {projects.length === 0 ? (
          <div className="col-span-full text-center py-12">
            <Brain className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No projects available</h3>
            <p className="text-gray-600 mb-4">Create a project first to use the canvas</p>
            <button
              onClick={() => router.push('/projects')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <Plus className="w-5 h-5" />
              Create Project
            </button>
          </div>
        ) : (
          projects.map((project: any) => (
            <div
              key={project.id}
              onClick={() => router.push(`/canvas/${project.id}`)}
              className="bg-white p-6 rounded-lg border border-gray-200 hover:shadow-lg transition-shadow cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-4">
                <Brain className="w-8 h-8 text-purple-600 group-hover:scale-110 transition-transform" />
                <span className="text-xs text-gray-500">
                  {project.nodes_count || 0} nodes
                </span>
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">{project.name}</h3>
              <p className="text-sm text-gray-600">
                Click to open canvas
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}