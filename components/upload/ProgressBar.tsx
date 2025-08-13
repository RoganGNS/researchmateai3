// File: /components/upload/ProgressBar.tsx
import React from 'react';

interface ProgressBarProps {
  progress: number; // 0-100
  className?: string;
}

const ProgressBar: React.FC<ProgressBarProps> = ({ progress, className = '' }) => {
  // Ensure progress is between 0 and 100
  const clampedProgress = Math.min(Math.max(progress, 0), 100);
  
  return (
    <div className={`w-full ${className}`}>
      <div className="relative">
        {/* Background bar */}
        <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
          {/* Progress fill */}
          <div
            className="bg-indigo-600 h-full rounded-full transition-all duration-500 ease-out relative overflow-hidden"
            style={{ width: `${clampedProgress}%` }}
          >
            {/* Animated shine effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent
                           -skew-x-12 animate-shimmer" />
          </div>
        </div>
        
        {/* Progress text */}
        <div className="mt-2 flex justify-between items-center">
          <span className="text-sm text-gray-600">
            {clampedProgress < 100 ? 'Processing...' : 'Complete'}
          </span>
          <span className="text-sm font-medium text-gray-900">
            {clampedProgress}%
          </span>
        </div>
      </div>
    </div>
  );
};

export default ProgressBar;