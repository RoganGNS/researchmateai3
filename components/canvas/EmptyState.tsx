// File: /components/canvas/EmptyState.tsx
// ============================================================================
// Canvas Empty State Component
// ============================================================================

import React from 'react';
import { motion } from 'framer-motion';
import { FileText, ArrowDown, MousePointer2, Search } from 'lucide-react';
import { useRouter } from 'next/router';

interface EmptyStateProps {
  message?: string;
  showHints?: boolean;
}

export const EmptyCanvasState: React.FC<EmptyStateProps> = ({ 
  message = 'Start building your research canvas',
  showHints = true 
}) => {
  const router = useRouter();
  
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <div className="text-center max-w-2xl px-8">
        <motion.div
          initial={{ y: -20 }}
          animate={{ y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-8"
        >
          <FileText className="w-24 h-24 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h2 className="text-2xl font-semibold text-gray-600 dark:text-gray-400 mb-2">
            {message}
          </h2>
          <p className="text-gray-500 dark:text-gray-500">
            Your research journey begins here
          </p>
        </motion.div>
        
        {showHints && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="space-y-4"
          >
            <div className="flex items-center justify-center gap-8 text-sm text-gray-500 dark:text-gray-500">
              <div className="flex items-center gap-2">
                <MousePointer2 className="w-4 h-4" />
                <span>Drag papers from the sidebar</span>
              </div>
              <div className="flex items-center gap-2">
                <ArrowDown className="w-4 h-4" />
                <span>Drop them here</span>
              </div>
            </div>
            
            <div className="flex justify-center mt-6">
              <button
                onClick={() => router.push('/search')}
                className="pointer-events-auto flex items-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors shadow-lg hover:shadow-xl transform hover:scale-105"
              >
                <Search className="w-4 h-4" />
                Search for Papers
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};