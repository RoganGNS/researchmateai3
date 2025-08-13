// File: /pages/canvas/[projectId].tsx  
// ============================================================================
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { ReactFlowProvider } from 'reactflow';
import { useProjectData } from '@/hooks/useProjectData';
import { Loader2, AlertCircle } from 'lucide-react';
import { ProjectNode, ProjectEdge } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*                               UI helpers                                   */
/* -------------------------------------------------------------------------- */

const LoadingState: React.FC = () => (
  <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
    <div className="text-center">
      <Loader2 className="w-12 h-12 animate-spin text-gray-600 dark:text-gray-400 mx-auto mb-4" />
      <p className="text-gray-600 dark:text-gray-400">Loading canvas...</p>
    </div>
  </div>
);

const ErrorState: React.FC<{ error: string }> = ({ error }) => {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-red-200 dark:border-red-800 p-6 max-w-md w-full">
        <div className="flex items-start">
          <AlertCircle className="w-6 h-6 text-red-500 dark:text-red-400 mr-3 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
              Error Loading Canvas
            </h2>
            <p className="text-red-700 dark:text-red-400 text-sm">{error}</p>
            <button
              onClick={() => router.back()}
              className="mt-4 px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors text-sm"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                             Lazy‑load CanvasView                           */
/* -------------------------------------------------------------------------- */

interface CanvasViewProps {
  projectId: string;
  initialNodes: ProjectNode[];
  initialEdges: ProjectEdge[];
}

/**
 * Fix: Proper typing for dynamic import with explicit component type
 */
const DynamicCanvasView = dynamic(
  () => import('@/components/canvas/CanvasView').then((mod) => mod.default),
  { 
    ssr: false, 
    loading: () => <LoadingState /> 
  }
) as React.ComponentType<CanvasViewProps>;

/* -------------------------------------------------------------------------- */
/*                                Page component                              */
/* -------------------------------------------------------------------------- */

const CanvasPage: React.FC = () => {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (router.isReady) setIsReady(true);
  }, [router.isReady]);

  /** 读取并校验 projectId（保持原逻辑） */
  const rawId = router.query.projectId;
  const projectId = typeof rawId === 'string' ? rawId : null;

  const { project, nodes, edges, isLoading, error } = useProjectData(
    isReady ? projectId : null
  );

  if (!isReady || isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error.message} />;
  if (!project || !nodes || !edges || !projectId) return <ErrorState error="Project data not found" />;

  return (
    <ReactFlowProvider>
      <div className="h-screen">
        <DynamicCanvasView 
          projectId={projectId}
          initialNodes={nodes} 
          initialEdges={edges} 
        />
      </div>
    </ReactFlowProvider>
  );
};

export default CanvasPage;