// File: /components/feedback/SkeletonCard.tsx
'use client';

const SkeletonCard = () => (
  <div className="animate-pulse p-4 border rounded bg-gray-50">
    <div className="h-6 bg-gray-300 rounded w-2/3 mb-3"></div>
    <div className="h-4 bg-gray-300 rounded w-1/2 mb-2"></div>
    <div className="h-4 bg-gray-300 rounded w-3/4"></div>
  </div>
);

export default SkeletonCard;
