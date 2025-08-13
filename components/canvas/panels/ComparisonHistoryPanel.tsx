//File: /components/canvas/panels/ComparisonHistoryPanel.tsx
// ============================================================================

import React, { useState, useEffect } from 'react';
import { History, X, Calendar, FileText, Trash2, Search } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { formatDistanceToNow } from 'date-fns';

interface ComparisonHistoryItem {
  id: string;
  title: string;
  created_at: string;
  document_count: number;
  comparison_data: {
    commonThemes: string[];
    coreDifferences: string[];
    researchGaps: string[];
    methodologyMatrix: Array<{
      documentTitle: string;
      methodology: string;
      sampleSize: string;
      keyVariables: string;
    }>;
  };
}

interface ComparisonHistoryPanelProps {
  projectId: string;
  onLoadComparison: (comparison: ComparisonHistoryItem) => void;
}

export const ComparisonHistoryPanel: React.FC<ComparisonHistoryPanelProps> = ({
  projectId,
  onLoadComparison,
}) => {
  const [history, setHistory] = useState<ComparisonHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, [projectId]);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<{ history: ComparisonHistoryItem[] }>(
        `/api/projects/${projectId}/comparison-history`
      );
      setHistory(response.history || []);
    } catch (error) {
      console.error('Failed to load comparison history:', error);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, historyId: string) => {
    e.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this comparison from history?')) {
      return;
    }

    try {
      await apiClient.delete(`/api/projects/comparison-history/${historyId}`);
      setHistory(prev => prev.filter(item => item.id !== historyId));
    } catch (error) {
      console.error('Failed to delete comparison:', error);
      alert('Failed to delete comparison. Please try again.');
    }
  };

  const filteredHistory = history.filter(item =>
    item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.comparison_data.commonThemes.some(theme => 
      theme.toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  return (
    <div className="w-96 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-gray-600 dark:text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Comparison History
            </h2>
          </div>
        </div>
        
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search comparisons..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
            {searchTerm ? 'No comparisons found matching your search.' : 'No comparison history yet.'}
          </div>
        ) : (
          <div className="p-2 space-y-2">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  setSelectedId(item.id);
                  onLoadComparison(item);
                }}
                className={`
                  p-3 rounded-lg cursor-pointer transition-all duration-200
                  ${selectedId === item.id 
                    ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' 
                    : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'
                  }
                  border border-transparent hover:border-gray-200 dark:hover:border-gray-600
                `}
              >
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-medium text-gray-900 dark:text-white text-sm line-clamp-2">
                    {item.title}
                  </h3>
                  <button
                    onClick={(e) => handleDelete(e, item.id)}
                    className="p-1 hover:bg-red-100 dark:hover:bg-red-900/20 rounded transition-colors"
                    aria-label="Delete comparison"
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </button>
                </div>
                
                <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>
                      {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    <span>{item.document_count} documents</span>
                  </div>
                </div>
                
                {/* Preview of themes */}
                {item.comparison_data.commonThemes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.comparison_data.commonThemes.slice(0, 3).map((theme, index) => (
                      <span
                        key={index}
                        className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-full"
                      >
                        {theme}
                      </span>
                    ))}
                    {item.comparison_data.commonThemes.length > 3 && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        +{item.comparison_data.commonThemes.length - 3} more
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};