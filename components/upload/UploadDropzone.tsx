// File: /components/upload/UploadDropzone.tsx
import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, X, Loader2, Lock, FileSearch } from 'lucide-react';

interface UploadDropzoneProps {
  file: File | null;
  onFileSelect: (file: File) => void;
  onFileRemove: () => void;
  onUpload: () => void;
  loading: boolean;
  buttonText?: string; // New prop for custom button text
}

const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  file,
  onFileSelect,
  onFileRemove,
  onUpload,
  loading,
  buttonText = 'Analyze Paper' // Default text
}) => {
  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    if (rejectedFiles.length > 0) {
      alert('Please upload a valid PDF file only.');
      return;
    }

    if (acceptedFiles.length > 0) {
      const uploadedFile = acceptedFiles[0];
      if (uploadedFile.size > 30 * 1024 * 1024) {
        alert('File size must be less than 30MB.');
        return;
      }
      onFileSelect(uploadedFile);
    }
  }, [onFileSelect]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf']
    },
    maxFiles: 1,
    multiple: false
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      {/* Dropzone Area */}
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer
          transition-all duration-200
          ${isDragActive 
            ? 'border-indigo-500 bg-indigo-50' 
            : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'}
        `}
      >
        <input {...getInputProps()} />
        <Upload className={`
          mx-auto h-12 w-12 mb-4 transition-colors
          ${isDragActive ? 'text-indigo-500' : 'text-gray-400'}
        `} />
        
        {isDragActive ? (
          <div>
            <p className="text-lg font-semibold text-indigo-600">Drop your PDF here</p>
            <p className="text-sm text-indigo-500 mt-1">Release to upload</p>
          </div>
        ) : (
          <div>
            <p className="text-lg font-medium text-gray-700">
              Drag and drop your research paper
            </p>
            <p className="text-sm text-gray-500 mt-2">
              or click to browse from your computer
            </p>
            <p className="text-xs text-gray-400 mt-4">
              PDF files only • Maximum 30MB
            </p>
          </div>
        )}
      </div>

      {/* Selected File */}
      {file && (
        <div className="mt-4 p-3 bg-indigo-50 rounded-lg flex items-center justify-between">
          <div className="flex items-center space-x-3 min-w-0">
            <FileText className="h-8 w-8 text-indigo-600 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-900 truncate">
                {file.name}
              </p>
              <p className="text-xs text-gray-600">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
          </div>
          <button
            onClick={onFileRemove}
            className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 
                     rounded-lg transition-all duration-200"
            aria-label="Remove file"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        {/* Upload Button */}
        <button
          onClick={onUpload}
          disabled={!file || loading}
          className={`
            flex-1 py-3 px-4 rounded-lg font-medium transition-all duration-200
            flex items-center justify-center
            ${file && !loading
              ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm hover:shadow-md'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'}
          `}
        >
          {loading ? (
            <>
              <Loader2 className="animate-spin h-5 w-5 mr-2" />
              {buttonText}
            </>
          ) : (
            <>
              <FileSearch className="h-5 w-5 mr-2" />
              {buttonText}
            </>
          )}
        </button>

        {/* Deep Research Button with Tooltip */}
        <div className="relative group">
          <button
            disabled
            className="w-full sm:w-auto bg-gray-300 text-gray-600 px-4 py-3 rounded-lg 
                     font-medium cursor-not-allowed flex items-center justify-center"
          >
            <Lock className="h-4 w-4 mr-2" />
            Deep Research (Pro)
          </button>
          <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity 
                        duration-300 bg-gray-700 text-white text-xs rounded px-2 py-1 
                        bottom-full mb-2 left-1/2 transform -translate-x-1/2 
                        whitespace-nowrap pointer-events-none z-10">
            Upgrade to Pro to unlock this feature
            <div className="absolute top-full left-1/2 transform -translate-x-1/2 
                          w-0 h-0 border-l-4 border-r-4 border-t-4 
                          border-l-transparent border-r-transparent border-t-gray-700"></div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UploadDropzone;