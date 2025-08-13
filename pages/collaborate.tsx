// File: /pages/collaborate.tsx
// ============================================================================
// Collaborate Page
// ============================================================================

import React from 'react';
import { Users, UserPlus, Share2, Lock } from 'lucide-react';

export default function CollaboratePage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Collaborate</h1>
        <p className="text-gray-600 mt-2">Share and collaborate on research projects</p>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-8">
        <div className="text-center">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No collaborators yet</h3>
          <p className="text-gray-600 mb-4">Invite team members to collaborate on your research</p>
          <button className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <UserPlus className="w-5 h-5" />
            Invite Collaborators
          </button>
        </div>

        <div className="mt-8 pt-8 border-t border-gray-200">
          <h3 className="font-medium text-gray-900 mb-4">Sharing Settings</h3>
          <div className="space-y-3">
            <label className="flex items-center gap-3">
              <input type="checkbox" className="w-4 h-4 text-blue-600 rounded" />
              <Lock className="w-4 h-4 text-gray-400" />
              <span className="text-sm text-gray-700">Keep projects private by default</span>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" className="w-4 h-4 text-blue-600 rounded" />
              <Share2 className="w-4 h-4 text-gray-400" />
              <span className="text-sm text-gray-700">Allow collaborators to invite others</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}