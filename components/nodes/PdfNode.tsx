//File: /components/nodes/PdfNode.tsx
// ============================================================================
// PDF Node Component - Enterprise Edition with Security
// ============================================================================

import React, { memo, useState } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { motion } from 'framer-motion';
import { 
  FileText, Users, Calendar, ExternalLink, 
  ChevronDown, ChevronUp, Sparkles, AlertCircle 
} from 'lucide-react';
import type { ProcessedDocument } from '@/types/api/documents';
import { sanitizeHtml } from '@/utils/sanitizer';

interface PdfNodeProps extends NodeProps<ProcessedDocument> {
  data: ProcessedDocument;
}

const PdfNode: React.FC<PdfNodeProps> = memo(({ data, selected }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  // Sanitize all displayed content
  const safeTitle = sanitizeHtml(data.title || 'Untitled Document');
  const safeAbstract = sanitizeHtml(data.abstract || '');
  const safeAuthors = data.authors?.map(author => 
    typeof author === 'string' ? sanitizeHtml(author) : author
  ) || [];
  
  const safeSummary = data.analysis_result?.summary 
    ? sanitizeHtml(data.analysis_result.summary) 
    : '';
  
  const safeKeyFindings = data.analysis_result?.key_findings?.map(finding => 
    sanitizeHtml(finding)
  ) || [];
  
  const safeMethodology = data.analysis_result?.methodology 
    ? sanitizeHtml(data.analysis_result.methodology)
    : '';
  
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.02 }}
      className={`
        bg-white dark:bg-gray-800 rounded-lg shadow-lg border-2 p-4
        min-w-[300px] max-w-[400px]
        ${selected 
          ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-900' 
          : 'border-gray-200 dark:border-gray-700'
        }
      `}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 bg-gray-400 border-2 border-white dark:border-gray-800"
      />
      
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 
            className="font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 flex-1"
            dangerouslySetInnerHTML={{ __html: safeTitle }}
          />
          <FileText className="w-5 h-5 text-blue-500 flex-shrink-0" />
        </div>
        
        {/* Metadata */}
        <div className="flex flex-wrap gap-3 text-xs text-gray-600 dark:text-gray-400">
          {safeAuthors.length > 0 && (
            <div className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              <span className="line-clamp-1">
                {safeAuthors.slice(0, 2).join(', ')}
                {safeAuthors.length > 2 && ` +${safeAuthors.length - 2}`}
              </span>
            </div>
          )}
          
          {data.year && (
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{data.year}</span>
            </div>
          )}
          
          {data.pdf_url && (
            <a
              href={data.pdf_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-blue-500 hover:text-blue-600"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="w-3 h-3" />
              <span>View</span>
            </a>
          )}
        </div>
      </div>
      
      {/* Abstract */}
      {safeAbstract && (
        <div className="mb-3">
          <p 
            className="text-sm text-gray-700 dark:text-gray-300 line-clamp-3"
            dangerouslySetInnerHTML={{ __html: safeAbstract }}
          />
        </div>
      )}
      
      {/* AI Analysis */}
      {data.analysis_result && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-3">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="w-full flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
          >
            <div className="flex items-center gap-1">
              <Sparkles className="w-4 h-4 text-purple-500" />
              <span>AI Analysis</span>
              {data.analysis_result.confidence_score && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  ({Math.round(data.analysis_result.confidence_score * 100)}%)
                </span>
              )}
            </div>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mt-3 space-y-3 text-sm"
            >
              {safeSummary && (
                <div>
                  <p className="font-medium text-gray-700 dark:text-gray-300 mb-1">Summary:</p>
                  <p 
                    className="text-gray-600 dark:text-gray-400"
                    dangerouslySetInnerHTML={{ __html: safeSummary }}
                  />
                </div>
              )}
              
              {safeKeyFindings.length > 0 && (
                <div>
                  <p className="font-medium text-gray-700 dark:text-gray-300 mb-1">Key Findings:</p>
                  <ul className="list-disc list-inside text-gray-600 dark:text-gray-400 space-y-1">
                    {safeKeyFindings.slice(0, 3).map((finding, index) => (
                      <li 
                        key={index}
                        dangerouslySetInnerHTML={{ __html: finding }}
                      />
                    ))}
                  </ul>
                </div>
              )}
              
              {safeMethodology && (
                <div>
                  <p className="font-medium text-gray-700 dark:text-gray-300 mb-1">Methodology:</p>
                  <p 
                    className="text-gray-600 dark:text-gray-400"
                    dangerouslySetInnerHTML={{ __html: safeMethodology }}
                  />
                </div>
              )}
            </motion.div>
          )}
        </div>
      )}
      
      {/* Status indicator */}
      {data.status === 'processing' && (
        <div className="mt-3 flex items-center gap-2 text-xs text-yellow-600 dark:text-yellow-400">
          <AlertCircle className="w-3 h-3" />
          <span>Processing...</span>
        </div>
      )}
      
      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 bg-gray-400 border-2 border-white dark:border-gray-800"
      />
    </motion.div>
  );
});

PdfNode.displayName = 'PdfNode';

export default PdfNode;