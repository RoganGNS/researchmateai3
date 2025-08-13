// File: /pages/upload.tsx
// ========================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Head from 'next/head';
import UploadDropzone from '../components/upload/UploadDropzone';
import AnalysisResult from '../components/upload/AnalysisResult';
import Alerts from '../components/upload/Alerts';
import ProgressBar from '../components/upload/ProgressBar';
import { callApi, ApiClientError } from '../lib/apiClient';
import { AlertType } from '../lib/types';
import { UPLOAD_CONFIG, ERROR_MESSAGES } from '../lib/config/upload';
import { validateFileClient } from '../lib/validation/upload';
import { getUserFriendlyError } from '../lib/utils/error';

// TypeScript interfaces
export interface Source {
  page: number;
  snippet: string;
}

export interface AnalysisData {
  research_question: string;
  methods: string;
  findings: string;
  keywords: string[];
  sources: Source[];
}

interface InitializeResponse {
  signedUrl: string;
  uploadId: string;
  expiresAt: string;
}

interface PollStatusResponse {
  status: 'uploading' | 'queued' | 'processing' | 'done' | 'error';
  progressPct: number;
  data?: AnalysisData;
  error?: string;
}

// Setup monitoring - define locally if needed
declare global {
  interface Window {
    Sentry?: {
      captureException: (error: any, context?: any) => void;
    };
  }
}

// Optional: Setup error monitoring if Sentry is available
if (typeof window !== 'undefined' && window.Sentry) {
  // You can add a global error handler here if needed
  window.addEventListener('unhandledrejection', (event) => {
    if (window.Sentry && event.reason instanceof ApiClientError) {
      window.Sentry.captureException(event.reason, {
        tags: {
          request_id: event.reason.requestId,
          error_code: event.reason.code,
        }
      });
    }
  });
}

const UploadPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [alert, setAlert] = useState<AlertType | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [uploadState, setUploadState] = useState<'idle' | 'initializing' | 'uploading' | 'processing' | 'done' | 'error'>('idle');
  
  // Refs
  const pollingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPollingRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  // Map backend progress (0-100) to display progress (35-100)
  const mapProgress = (backendProgress: number): number => {
    return 35 + (backendProgress * 0.65);
  };

  // Enhanced file selection with validation
  const handleFileSelect = (selectedFile: File): void => {
    const validation = validateFileClient(selectedFile);
    
    if (!validation.valid) {
      setAlert({
        type: 'error',
        message: validation.error || 'Invalid file'
      });
      return;
    }
    
    // Fix object URL memory leak
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }
    
    setFile(selectedFile);
    setAnalysis(null);
    setAlert(null);
    setProgress(0);
    setUploadState('idle');
    
    // Create object URL for PDF
    const url = URL.createObjectURL(selectedFile);
    setPdfUrl(url);
  };

  // Handle file removal
  const handleFileRemove = (): void => {
    cleanup();
    setFile(null);
    setAnalysis(null);
    setAlert(null);
    setProgress(0);
    setUploadState('idle');
    setUploadId(null);
    
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
  };

  // Poll status endpoint with retry logic
  const pollStatus = async (id: string): Promise<void> => {
    if (isPollingRef.current) return;
    isPollingRef.current = true;
    
    let attempts = 0;
    const maxAttempts = Math.floor(UPLOAD_CONFIG.POLLING_TIMEOUT / UPLOAD_CONFIG.POLLING_INTERVAL);
    consecutiveErrorsRef.current = 0;
    
    const poll = async () => {
      try {
        const statusData = await callApi<PollStatusResponse>(
          `/api/poll-status?id=${id}`,
          'GET',
          undefined,
          { 
            retry: { 
              attempts: 2, 
              delay: 500,
              shouldRetry: (error) => error.code === 'NETWORK_ERROR'
            }
          }
        );
        
        // Reset consecutive errors on success
        consecutiveErrorsRef.current = 0;
        
        // Map progress to 35-100 range
        const mappedProgress = statusData.status === 'processing' 
          ? mapProgress(statusData.progressPct)
          : statusData.progressPct;
        
        setProgress(prev => Math.max(prev, mappedProgress));
        
        if (statusData.status === 'done') {
          setUploadState('done');
          setLoading(false);
          isPollingRef.current = false;
          
          // Clear file reference to free memory
          setFile(null);
          
          setAlert({
            type: 'success',
            message: 'Upload successful! Your research paper has been analyzed.'
          });
          
          if (statusData.data) {
            setAnalysis(statusData.data);
          }
          return;
        } else if (statusData.status === 'error') {
          throw new Error(statusData.error || 'Processing failed');
        } else {
          setUploadState('processing');
        }
        
        attempts++;
        if (attempts < maxAttempts && isPollingRef.current) {
          pollingTimerRef.current = setTimeout(poll, UPLOAD_CONFIG.POLLING_INTERVAL);
        } else if (attempts >= maxAttempts) {
          throw new Error(ERROR_MESSAGES.PROCESSING_TIMEOUT);
        }
      } catch (error) {
        consecutiveErrorsRef.current++;
        
        // Allow up to 3 consecutive errors before failing
        if (consecutiveErrorsRef.current < 3 && attempts < maxAttempts) {
          pollingTimerRef.current = setTimeout(poll, UPLOAD_CONFIG.POLLING_INTERVAL * 2);
          return;
        }
        
        setUploadState('error');
        setLoading(false);
        isPollingRef.current = false;
        
        const errorMessage = error instanceof ApiClientError 
          ? getUserFriendlyError(error)
          : 'Error processing file';
        
        setAlert({
          type: 'error',
          message: errorMessage
        });

        // Send to monitoring if available
        if (window.Sentry && error instanceof ApiClientError) {
          window.Sentry.captureException(error, {
            tags: {
              request_id: error.requestId,
              error_code: error.code,
            }
          });
        }
      }
    };
    
    poll();
  };

  // Enhanced upload with progress tracking
  const handleUpload = async (): Promise<void> => {
    if (!file || loading) return;

    setLoading(true);
    setAlert(null);
    setProgress(0);
    setUploadState('initializing');

    try {
      // Initialize with timeout
      const { signedUrl, uploadId: newUploadId, expiresAt } = await callApi<InitializeResponse>(
        '/api/upload/initialize',
        'POST',
        {
          filename: file.name,
          filesize: file.size
        },
        {
          timeout: 10000,
          retry: { attempts: 2, delay: 1000 }
        }
      );

      setUploadId(newUploadId);
      setUploadState('uploading');

      // Upload with progress tracking
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      
      // Track upload progress
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const percentComplete = Math.round((e.loaded / e.total) * 30);
          setProgress(percentComplete);
        }
      });

      // Create promise for XHR
      const uploadPromise = new Promise((resolve, reject) => {
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(xhr.response);
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        });
        
        xhr.addEventListener('error', () => reject(new Error('Upload failed')));
        xhr.addEventListener('abort', () => reject(new Error('Upload cancelled')));
      });

      // Setup and send
      xhr.open('PUT', signedUrl);
      xhr.setRequestHeader('Content-Type', 'application/pdf');
      xhr.send(file);

      // Wait for upload with timeout
      const uploadTimeout = new Date(expiresAt).getTime() - Date.now() - 60000;
      await Promise.race([
        uploadPromise,
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error(ERROR_MESSAGES.UPLOAD_TIMEOUT)), uploadTimeout)
        )
      ]);

      setProgress(30);

      // Mark upload as complete
      await callApi('/api/upload/complete', 'POST', 
        { uploadId: newUploadId },
        { 
          retry: { attempts: 3, delay: 2000 },
          timeout: 15000 
        }
      );

      setUploadState('processing');
      setProgress(35);
      
      // Start polling
      await pollStatus(newUploadId);

    } catch (error) {
      setUploadState('error');
      setLoading(false);
      
      const errorMessage = error instanceof ApiClientError 
        ? getUserFriendlyError(error)
        : error instanceof Error 
        ? error.message 
        : 'Error uploading file';
      
      setAlert({
        type: 'error',
        message: errorMessage
      });

      // Send to monitoring if available
      if (window.Sentry && error instanceof ApiClientError) {
        window.Sentry.captureException(error, {
          tags: {
            request_id: error.requestId,
            error_code: error.code,
          }
        });
      }
    }
  };

  // Cleanup function
  const cleanup = useCallback(() => {
    // Abort XHR if in progress
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    
    // Clear polling
    if (pollingTimerRef.current) {
      clearTimeout(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
    isPollingRef.current = false;
    consecutiveErrorsRef.current = 0;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [cleanup, pdfUrl]);

  // Add download button for completed analysis
  const handleDownloadAnalyzedPdf = async () => {
    if (!uploadId) return;
    
    try {
      const { signedUrl } = await callApi<{ signedUrl: string }>(
        `/api/uploads/${uploadId}/download`,
        'GET'
      );
      
      window.open(signedUrl, '_blank');
    } catch (error) {
      setAlert({
        type: 'error',
        message: 'Failed to download PDF'
      });
    }
  };

  // Get button text based on upload state
  const getButtonText = () => {
    switch (uploadState) {
      case 'initializing':
        return 'Initializing...';
      case 'uploading':
        return 'Uploading...';
      case 'processing':
        return 'Processing...';
      case 'done':
        return 'Done';
      case 'error':
        return 'Retry Upload';
      default:
        return 'Analyze Paper';
    }
  };

  return (
    <>
      <Head>
        <title>Upload Research Paper - ResearchMateAI</title>
        <meta name="description" content="Upload your research paper for AI-powered analysis" />
      </Head>

      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Page Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 sm:text-4xl">
              Research Paper Analysis
            </h1>
            <p className="mt-3 text-lg text-gray-600 max-w-2xl mx-auto">
              Upload your academic paper for AI-powered insights and analysis
            </p>
          </div>

          {/* Alert Messages */}
          {alert && (
            <Alerts alert={alert} onClose={() => setAlert(null)} />
          )}

          {/* Upload Section or Analysis Results */}
          {!analysis ? (
            <>
              <UploadDropzone
                file={file}
                onFileSelect={handleFileSelect}
                onFileRemove={handleFileRemove}
                onUpload={handleUpload}
                loading={loading}
                buttonText={getButtonText()}
              />
              
              {/* Progress Bar */}
              {loading && progress > 0 && (
                <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {uploadState === 'uploading' && 'Uploading document...'}
                        {uploadState === 'processing' && 'Processing your research paper...'}
                      </h3>
                      <ProgressBar progress={progress} />
                    </div>
                    
                    {uploadState === 'processing' && (
                      <p className="text-sm text-gray-600">
                        This may take a few minutes depending on the size and complexity of your document.
                      </p>
                    )}
                  </div>
                </div>
              )}
              
              {/* Status message when progress is 0 */}
              {loading && progress === 0 && (
                <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {uploadState === 'initializing' && 'Initializing upload...'}
                        {uploadState === 'uploading' && 'Uploading document...'}
                        {uploadState === 'processing' && 'Processing your research paper...'}
                      </h3>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}

          {/* Analysis Results */}
          {analysis && !loading && (
            <>
              <AnalysisResult analysis={analysis} pdfUrl={pdfUrl} />
              {uploadId && (
                <div className="mt-4 text-center">
                  <button
                    onClick={handleDownloadAnalyzedPdf}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700"
                  >
                    Download Analyzed PDF
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default UploadPage;