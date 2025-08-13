// File: /pages/library.tsx
// ============================================================================
// Library Page
// ============================================================================

import React from 'react';
import { BookOpen, FileText, Download } from 'lucide-react';

export default function LibraryPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Library</h1>
        <p className="text-gray-600 mt-2">Your collection of research papers and documents</p>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-8">
        <div className="text-center">
          <BookOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Your library is empty</h3>
          <p className="text-gray-600 mb-4">Upload documents to build your research library</p>
          <button
            onClick={() => window.location.href = '/upload'}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Download className="w-5 h-5" />
            Upload Documents
          </button>
        </div>
      </div>
    </div>
  );
}