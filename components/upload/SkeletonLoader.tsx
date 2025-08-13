import React from 'react';

const SkeletonLoader: React.FC = () => {
  return (
    <div className="animate-pulse space-y-8">
      {/* Research Question Skeleton */}
      <div className="space-y-3">
        <div className="h-6 bg-gray-300 rounded w-2/3"></div>
        <div className="space-y-2">
          <div className="h-4 bg-gray-300 rounded w-full"></div>
          <div className="h-4 bg-gray-300 rounded w-5/6"></div>
        </div>
      </div>

      {/* Methods Skeleton */}
      <div className="space-y-3">
        <div className="h-6 bg-gray-300 rounded w-1/2"></div>
        <div className="space-y-2">
          <div className="h-4 bg-gray-300 rounded w-full"></div>
          <div className="h-4 bg-gray-300 rounded w-3/4"></div>
          <div className="h-4 bg-gray-300 rounded w-4/5"></div>
        </div>
      </div>

      {/* Findings Skeleton */}
      <div className="space-y-3">
        <div className="h-6 bg-gray-300 rounded w-1/2"></div>
        <div className="space-y-2">
          <div className="h-4 bg-gray-300 rounded w-full"></div>
          <div className="h-4 bg-gray-300 rounded w-5/6"></div>
          <div className="h-4 bg-gray-300 rounded w-3/4"></div>
          <div className="h-4 bg-gray-300 rounded w-4/5"></div>
        </div>
      </div>

      {/* Keywords Skeleton */}
      <div className="space-y-3">
        <div className="h-6 bg-gray-300 rounded w-1/3"></div>
        <div className="flex flex-wrap gap-2">
          <div className="h-8 bg-gray-300 rounded-full w-20"></div>
          <div className="h-8 bg-gray-300 rounded-full w-24"></div>
          <div className="h-8 bg-gray-300 rounded-full w-16"></div>
          <div className="h-8 bg-gray-300 rounded-full w-28"></div>
          <div className="h-8 bg-gray-300 rounded-full w-20"></div>
        </div>
      </div>

      {/* Sources Skeleton */}
      <div className="space-y-3">
        <div className="h-6 bg-gray-300 rounded w-1/3"></div>
        <div className="space-y-3">
          {[1, 2, 3].map((index) => (
            <div key={index} className="p-4 bg-gray-100 rounded-lg">
              <div className="h-4 bg-gray-300 rounded w-20 mb-2"></div>
              <div className="h-3 bg-gray-200 rounded w-full"></div>
              <div className="h-3 bg-gray-200 rounded w-4/5 mt-1"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SkeletonLoader;