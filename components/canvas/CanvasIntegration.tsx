// File: /components/canvas/CanvasIntegration.tsx
// ============================================================================
// Canvas Integration Example - How to Add Citation Features to CanvasView
// ============================================================================

import React, { useCallback } from 'react';
import { Plus, BookOpen } from 'lucide-react';
import { CitationManagerButton } from '@/components/citation/CitationManagerToggle';
import { CitationManagerPanel } from '@/components/canvas/panels/CitationManagerPanel';
import { useCitationStore } from '@/stores/citationStore';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';
import type { ProcessedDocument } from '@/types/api/documents';
import type { PdfNodeData } from '@/types/canvas/menus';
import type { Citation } from '@/lib/types';

/**
 * Example: Enhanced Canvas Toolbar with Citation Manager
 * Add this to your existing CanvasView toolbar
 */
export const EnhancedCanvasToolbar: React.FC = () => {
  const [showCitationPanel, setShowCitationPanel] = React.useState(false);
  
  return (
    <div className="absolute top-4 left-4 z-10 flex gap-2">
      {/* Existing canvas buttons */}
      <button
        onClick={() => {/* Add note logic */}}
        className="flex items-center gap-2 px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium transition-colors"
      >
        <Plus size={16} />
        Add Note
      </button>
      
      {/* New Citation Manager Button */}
      <CitationManagerButton 
        onClick={() => setShowCitationPanel(!showCitationPanel)}
        showCount={true}
      />
      
      {/* Citation Panel */}
      {showCitationPanel && (
        <CitationManagerPanel
          isOpen={showCitationPanel}
          onToggle={setShowCitationPanel}
        />
      )}
    </div>
  );
};

/**
 * Example: Enhanced PDF Node Menu with Citation Generation
 * Add citation generation to existing PDF node context menu
 */
export const EnhancedPdfNodeMenu: React.FC<{
  data: PdfNodeData;
  onClose: () => void;
}> = ({ data, onClose }) => {
  const { addCitation } = useCitationStore(); // Fixed: changed from generateCitation to addCitation
  
  const handleGenerateCitation = useCallback(async () => {
    try {
      // Check if document has required metadata
      if (!data.title || !data.authors?.length) {
        showToast.warning('Insufficient document metadata', {
          description: 'Please ensure the document has title and authors.',
        });
        return;
      }
      
      // Prepare citation request
      const citationRequest = {
        title: data.title,
        authors: data.authors,
        year: data.year || undefined,
        journal: data.journal,
        doi: data.doi,
        url: data.pdf_url,
        accessDate: new Date().toISOString().split('T')[0],
      };
      
      // Generate citation using the API
      const response = await fetch('/api/citations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(citationRequest),
      });
      
      if (!response.ok) {
        throw new Error('Failed to generate citation');
      }
      
      const { formats } = await response.json();
      
      // Add to citation store using addCitation
      const citationId = addCitation({
        sourceTitle: data.title,
        formats,
        metadata: {
          authors: data.authors,
          year: data.year || undefined,
          journal: data.journal,
          doi: data.doi,
          url: data.pdf_url,
          generatedAt: new Date().toISOString(),
        },
        tags: ['pdf-node', `node-${data.id}`],
      });
      
      showToast.success('Citation generated', {
        description: 'Added to Citation Manager',
        action: {
          label: 'View',
          onClick: () => {
            const event = new CustomEvent('open-citation-manager');
            window.dispatchEvent(event);
          },
        },
      });
      
      logger.info('Citation generated from PDF node', {
        nodeId: data.id,
        citationId,
      });
      
    } catch (error) {
      logger.error('Failed to generate citation from PDF node', { error });
      showToast.error('Failed to generate citation');
    } finally {
      onClose();
    }
  }, [data, addCitation, onClose]); // Fixed: changed dependency from generateCitation to addCitation
  
  return (
    <div className="context-menu">
      {/* Existing menu items */}
      <button onClick={() => {/* Extract summary */}}>
        Extract Summary
      </button>
      
      {/* New Citation Generation Item */}
      <button
        onClick={handleGenerateCitation}
        className="flex items-center gap-2 w-full px-4 py-2 text-left hover:bg-gray-100"
      >
        <BookOpen className="w-4 h-4" />
        Generate Citation
      </button>
    </div>
  );
};

/**
 * Example: Canvas to Citation Integration Hook
 * Use this hook to integrate citations with canvas nodes
 */
export const useCanvasCitationIntegration = () => {
  const { addCitation, getCitationById } = useCitationStore();
  
  /**
   * Create a citation from a PDF node
   */
  const createCitationFromNode = useCallback(async (
    node: ProcessedDocument
  ): Promise<string> => {
    try {
      // Generate citation formats via API
      const response = await fetch('/api/citations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: node.title,
          authors: node.authors,
          year: node.year || undefined,
          journal: node.journal,
          doi: node.doi,
          url: node.pdf_url,
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to generate citation');
      }
      
      const { formats } = await response.json();
      
      // Add to store using addCitation
      const citationId = addCitation({
        sourceTitle: node.title,
        formats,
        metadata: {
          authors: node.authors,
          year: node.year || undefined,
          journal: node.journal,
          doi: node.doi,
          url: node.pdf_url,
          generatedAt: new Date().toISOString(),
        },
        tags: ['canvas-node', `node-${node.id}`],
      });
      
      return citationId;
    } catch (error) {
      logger.error('Failed to create citation from node', { error, nodeId: node.id });
      throw error;
    }
  }, [addCitation]);
  
  /**
   * Link a citation to a canvas node
   */
  const linkCitationToNode = useCallback((
    citationId: string,
    nodeId: string
  ): boolean => {
    const citation = getCitationById(citationId);
    if (!citation) {
      logger.warn('Citation not found', { citationId });
      return false;
    }
    
    // Add node reference to citation tags
    const updatedTags = [...(citation.tags || []), `linked-node-${nodeId}`];
    
    // Update citation in store
    // Note: You would need to add an updateCitation method to your store
    logger.info('Citation linked to node', { citationId, nodeId });
    
    return true;
  }, [getCitationById]);
  
  /**
   * Generate citations for multiple selected PDF nodes
   */
  const generateBulkCitations = useCallback(async (
    nodes: ProcessedDocument[]
  ) => {
    const results: Array<{ nodeId: string; citationId?: string; error?: any; success: boolean }> = [];
    let successCount = 0;
    let failureCount = 0;
    
    for (const node of nodes) {
      try {
        const citationId = await createCitationFromNode(node);
        results.push({ nodeId: node.id, citationId, success: true });
        successCount++;
      } catch (error) {
        results.push({ nodeId: node.id, error, success: false });
        failureCount++;
      }
    }
    
    // Show summary toast
    if (successCount > 0) {
      showToast.success(`Generated ${successCount} citation${successCount > 1 ? 's' : ''}`, {
        description: failureCount > 0 ? `${failureCount} failed` : undefined,
      });
    } else {
      showToast.error('Failed to generate citations');
    }
    
    return results;
  }, [createCitationFromNode]);
  
  return {
    createCitationFromNode,
    linkCitationToNode,
    generateBulkCitations,
  };
};

/**
 * Example: Complete Canvas View Integration
 * This shows how to add all citation features to your existing CanvasView
 */
export const CanvasViewWithCitations: React.FC<{ 
  projectId: string;
  selectedNodes?: ProcessedDocument[]; // Made optional with default value
}> = ({ projectId, selectedNodes = [] }) => {
  const [showCitations, setShowCitations] = React.useState(false);
  const { createCitationFromNode, generateBulkCitations } = useCanvasCitationIntegration();
  
  // Handle PDF node context menu with citation option
  const handlePdfNodeContextMenu = useCallback(async (node: ProcessedDocument) => {
    // Show context menu with citation option
    const menuItems = [
      {
        label: 'Generate Citation',
        icon: <BookOpen className="w-4 h-4" />,
        onClick: async () => {
          try {
            const citationId = await createCitationFromNode(node);
            showToast.success('Citation generated');
          } catch (error) {
            showToast.error('Failed to generate citation');
          }
        },
      },
      // Other menu items...
    ];
    
    // Display menu (implementation depends on your menu system)
    console.log('Menu items:', menuItems);
  }, [createCitationFromNode]);
  
  // Handle bulk operations on selected nodes
  const handleBulkCitationGeneration = useCallback(async (nodes: ProcessedDocument[]) => {
    const pdfNodes = nodes.filter(node => node.pdf_url);
    
    if (pdfNodes.length === 0) {
      showToast.warning('No PDF documents selected');
      return;
    }
    
    await generateBulkCitations(pdfNodes);
  }, [generateBulkCitations]);
  
  return (
    <div className="canvas-container relative h-full">
      {/* Canvas Toolbar with Citation Button */}
      <div className="absolute top-4 left-4 z-10 flex gap-2">
        <CitationManagerButton 
          onClick={() => setShowCitations(!showCitations)}
        />
        
        {/* Bulk citation generation for selected nodes */}
        {selectedNodes.length > 0 && (
          <button
            onClick={() => handleBulkCitationGeneration(selectedNodes)}
            className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm"
          >
            Generate Citations for Selected ({selectedNodes.length})
          </button>
        )}
      </div>
      
      {/* Your existing canvas implementation */}
      {/* <ReactFlow ... /> */}
      
      {/* Citation Manager Panel */}
      {showCitations && (
        <CitationManagerPanel
          isOpen={showCitations}
          onToggle={setShowCitations}
        />
      )}
      
      {/* Floating Citation Toggle (alternative to toolbar button) */}
      {/* <CitationManagerToggle defaultOpen={false} position="bottom-right" /> */}
    </div>
  );
};

/**
 * Integration Instructions:
 * 
 * 1. Add CitationManagerButton to your canvas toolbar
 * 2. Add citation generation to PDF node context menus
 * 3. Use useCanvasCitationIntegration hook for citation operations
 * 4. Add CitationManagerPanel as a sidebar or modal
 * 5. Optional: Add CitationManagerToggle as a floating button
 * 
 * Events:
 * - 'open-citation-manager': Opens the citation panel
 * - 'close-citation-manager': Closes the citation panel
 * - 'toggle-citation-manager': Toggles the citation panel
 * 
 * Keyboard Shortcuts:
 * - Cmd/Ctrl + Shift + C: Toggle citation manager
 */

export default CanvasViewWithCitations;