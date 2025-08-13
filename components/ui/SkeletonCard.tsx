// File: /components/ui/SkeletonCard.tsx
import React from 'react';

interface SkeletonCardProps {
  lines?: number;
  className?: string;
  bgColor?: string;
  rounded?: string;
  widths?: string[];
  heights?: string[];
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({ 
  lines: propLines = 2, 
  className = '',
  bgColor = 'bg-gray-200 dark:bg-gray-700',
  rounded = 'rounded-lg',
  widths,
  heights
}) => {
  // Normalize lines based on provided arrays
  const lines = widths?.length ?? heights?.length ?? propLines;
  
  return (
    <div 
      className={`bg-white dark:bg-gray-800 ${rounded} border border-gray-200 dark:border-gray-700 p-6 animate-pulse ${className}`}
      role="presentation"
      aria-label="Loading"
    >
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className={`${bgColor} rounded ${index !== lines - 1 ? 'mb-3' : ''}`}
          style={{
            height: heights?.[index] || (index === 0 ? '20px' : '16px'),
            width: widths?.[index] || (index === 0 ? '75%' : '50%'),
            borderRadius: '4px'
          }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
};