//File: /components/modals/CompareCanvasModal.tsx
// ============================================================================
// Compare Canvas Modal - Enterprise Edition with Accessibility
// ============================================================================

import React, { useEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { X, GitCompare, FileText, AlertCircle } from 'lucide-react';
import { trapFocus, announceToScreenReader } from '@/utils/accessibility';

interface CompareCanvasModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompare: (nodeIds: string[]) => void;
  availableNodes: Array<{
    id: string;
    title: string;
    type: string;
  }>;
}

export const CompareCanvasModal: React.FC<CompareCanvasModalProps> = ({
  isOpen,
  onClose,
  onCompare,
  availableNodes,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [selectedNodes, setSelectedNodes] = React.useState<string[]>([]);

  // Focus management
  useEffect(() => {
    if (isOpen && closeButtonRef.current) {
      closeButtonRef.current.focus();
      announceToScreenReader('Compare documents modal opened');
    }
  }, [isOpen]);

  // Trap focus within modal
  useEffect(() => {
    if (isOpen && modalRef.current) {
      const cleanup = trapFocus(modalRef.current);
      return cleanup;
    }
  }, [isOpen]);

  const handleCompare = () => {
    if (selectedNodes.length >= 2) {
      onCompare(selectedNodes);
      onClose();
      announceToScreenReader(`Comparing ${selectedNodes.length} documents`);
    }
  };

  const toggleNodeSelection = (nodeId: string) => {
    setSelectedNodes(prev => 
      prev.includes(nodeId) 
        ? prev.filter(id => id !== nodeId)
        : [...prev, nodeId]
    );
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={onClose}>
      <AnimatePresence>
        {isOpen && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
              />
            </Dialog.Overlay>
            
            <Dialog.Content asChild>
              <motion.div
                ref={modalRef}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden z-50"
                role="dialog"
                aria-labelledby="modal-title"
                aria-describedby="modal-description"
              >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
                  <Dialog.Title asChild>
                    <h2 id="modal-title" className="text-xl font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <GitCompare className="w-5 h-5" />
                      Compare Documents
                    </h2>
                  </Dialog.Title>
                  
                  <Dialog.Close asChild>
                    <button
                      ref={closeButtonRef}
                      className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors
                               focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:focus:ring-offset-gray-800"
                      aria-label="Close modal"
                    >
                      <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                    </button>
                  </Dialog.Close>
                </div>
                
                {/* Content */}
                <div className="p-6 overflow-y-auto max-h-[50vh]">
                  <p id="modal-description" className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                    Select at least 2 documents to compare. The AI will analyze their similarities and differences.
                  </p>
                  
                  {availableNodes.length === 0 ? (
                    <div className="text-center py-8">
                      <FileText className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-gray-600 dark:text-gray-400">
                        No documents available on canvas
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {availableNodes.map(node => (
                        <button
                          key={node.id}
                          onClick={() => toggleNodeSelection(node.id)}
                          className={`
                            w-full p-3 rounded-lg border-2 transition-all text-left
                            focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:focus:ring-offset-gray-800
                            ${selectedNodes.includes(node.id)
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                            }
                          `}
                          aria-pressed={selectedNodes.includes(node.id)}
                          aria-label={`${selectedNodes.includes(node.id) ? 'Deselect' : 'Select'} ${node.title}`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`
                              w-5 h-5 rounded border-2 flex items-center justify-center
                              ${selectedNodes.includes(node.id)
                                ? 'border-blue-500 bg-blue-500'
                                : 'border-gray-400'
                              }
                            `}>
                              {selectedNodes.includes(node.id) && (
                                <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                              )}
                            </div>
                            <div className="flex-1">
                              <p className="font-medium text-gray-900 dark:text-gray-100">
                                {node.title}
                              </p>
                              <p className="text-xs text-gray-500 dark:text-gray-400">
                                {node.type}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  
                  {selectedNodes.length > 0 && selectedNodes.length < 2 && (
                    <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-yellow-600 dark:text-yellow-400 mt-0.5" />
                      <p className="text-sm text-yellow-700 dark:text-yellow-300">
                        Select at least 2 documents to enable comparison
                      </p>
                    </div>
                  )}
                </div>
                
                {/* Footer */}
                <div className="p-6 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors
                             focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:focus:ring-offset-gray-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCompare}
                    disabled={selectedNodes.length < 2}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                             focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:focus:ring-offset-gray-800"
                    aria-label={`Compare ${selectedNodes.length} selected documents`}
                  >
                    Compare {selectedNodes.length > 0 && `(${selectedNodes.length})`}
                  </button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
};