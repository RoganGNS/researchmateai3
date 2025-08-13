// File: /components/modals/CreateProjectModal.tsx

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { callApi, ApiClientError } from '../../lib/apiClient';
import { Project } from '../../lib/types';
import { API_ENDPOINTS } from '../../lib/constants/api';
import { PROJECT_CONSTANTS } from '../../lib/constants/project';
import { getUserFriendlyError } from '../../lib/utils/error';

interface CreateProjectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (project: Project) => void;
}

interface CreateProjectResponse {
  project: Project;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  onOpenChange,
  onCreated,
}) => {
  const [projectName, setProjectName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    if (!isCreating) {
      setProjectName('');
      setError('');
      onOpenChange(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = projectName.trim();
    
    if (!trimmedName) {
      setError('Project name is required');
      return;
    }

    if (trimmedName.length > PROJECT_CONSTANTS.MAX_NAME_LENGTH) {
      setError(`Project name must be ${PROJECT_CONSTANTS.MAX_NAME_LENGTH} characters or less`);
      return;
    }

    setIsCreating(true);
    setError('');

    try {
      const response = await callApi<CreateProjectResponse>(
        API_ENDPOINTS.createProject,
        'POST',
        { name: trimmedName }
      );

      if (response?.project) {
        onCreated(response.project);
        handleClose();
      } else {
        setError('Failed to create project - invalid response');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(getUserFriendlyError(err));
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
      console.error('Create project error:', err);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Give your project a name to get started. You can always change this later.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="project-name">
                Project Name
              </Label>
              <Input
                id="project-name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g., My Research Project"
                disabled={isCreating}
                aria-describedby={error ? 'project-name-error' : undefined}
                aria-invalid={!!error}
                autoComplete="off"
                autoFocus
                maxLength={PROJECT_CONSTANTS.MAX_NAME_LENGTH}
              />
              {error && (
                <p 
                  id="project-name-error" 
                  className="text-sm text-red-500"
                  role="alert"
                >
                  {error}
                </p>
              )}
            </div>
          </div>
          
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating}
              loading={isCreating}
            >
              {isCreating ? 'Creating...' : 'Create Project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};