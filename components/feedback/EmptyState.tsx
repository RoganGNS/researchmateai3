// File: /components/feedback/EmptyState.tsx
'use client';

interface EmptyStateProps {
  message: string;
  state: 'initial' | 'no-results';
}

const EmptyState = ({ message, state }: EmptyStateProps) => {
  const iconPath =
    state === 'initial'
      ? 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z'
      : 'M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';

  return (
    <div className="text-center py-12 transition-opacity duration-300 ease-in-out">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="mx-auto h-12 w-12 text-gray-400 mb-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d={iconPath}
        />
      </svg>
      <p className="text-gray-500">{message}</p>
    </div>
  );
};

export default EmptyState;
