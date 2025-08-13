// File: /components/feedback/ErrorAlert.tsx
'use client';

interface ErrorAlertProps {
  message: string;
}

const ErrorAlert = ({ message }: ErrorAlertProps) => (
  <div
    role="alert"
    className="flex items-center bg-red-100 text-red-800 px-4 py-2 rounded mb-4"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5 mr-2"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 8v4m0 4h.01M12 20a8 8 0 100-16 8 8 0 000 16z"
      />
    </svg>
    <span>{message}</span>
  </div>
);

export default ErrorAlert;
