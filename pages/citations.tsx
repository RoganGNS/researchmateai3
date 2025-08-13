// File: /pages/citations.tsx
// ============================================================================
// Citations Page
// ============================================================================

import React from 'react';
import { FileText, Copy, Download } from 'lucide-react';

export default function CitationsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Citations</h1>
        <p className="text-gray-600 mt-2">Manage and export your research citations</p>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-8">
        <div className="text-center">
          <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No citations yet</h3>
          <p className="text-gray-600 mb-4">Citations will appear here as you add references to your research</p>
          <div className="flex gap-3 justify-center">
            <button className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
              <Copy className="w-5 h-5" />
              Import Citations
            </button>
            <button className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
              <Download className="w-5 h-5" />
              Export Bibliography
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}