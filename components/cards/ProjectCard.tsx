// File: /components/cards/ProjectCard.tsx

import React from 'react';
import Link from 'next/link';
import { Calendar } from 'lucide-react';
import { Project } from '@/lib/types';

interface ProjectCardProps {
  project: Project;
}

const formatDate = (dateString: string): string => {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(date);
  } catch {
    return 'Invalid date';
  }
};

export const ProjectCard: React.FC<ProjectCardProps> = ({ project }) => (
  <Link
    href={`/canvas/${project.id}`}
    className="block bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 hover:border-gray-300 dark:hover:border-gray-600 hover:shadow-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900"
    data-testid={`project-card-${project.id}`}
    aria-label={`Open project ${project.name}`}
    scroll={false}
  >
    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2 truncate">
      {project.name}
    </h3>
    <div className="flex items-center text-sm text-gray-600 dark:text-gray-400">
      <Calendar className="w-4 h-4 mr-1" aria-hidden="true" />
      <time dateTime={project.created_at}>{formatDate(project.created_at)}</time>
    </div>
  </Link>
);