// File: /components/upload/Alerts.tsx
import React, { useEffect } from 'react';
import { AlertType } from '@/lib/types';
import { X, CheckCircle, AlertTriangle, Info } from 'lucide-react';

interface Props {
  alert: AlertType;
  onClose: () => void;
  autoDismissMs?: number;        // 默认 5 秒
}

const iconMap = {
  success: CheckCircle,
  error: AlertTriangle,
  warning: AlertTriangle,
  info: Info,
} as const;

// Tailwind 需要完整的类名，不能动态拼接
const styleMap = {
  success: {
    container: 'border-green-500 bg-green-50',
    icon: 'text-green-600',
    text: 'text-green-900',
    button: 'text-green-600 hover:bg-green-100 focus:ring-green-500',
  },
  error: {
    container: 'border-red-500 bg-red-50',
    icon: 'text-red-600',
    text: 'text-red-900',
    button: 'text-red-600 hover:bg-red-100 focus:ring-red-500',
  },
  warning: {
    container: 'border-yellow-500 bg-yellow-50',
    icon: 'text-yellow-600',
    text: 'text-yellow-900',
    button: 'text-yellow-600 hover:bg-yellow-100 focus:ring-yellow-500',
  },
  info: {
    container: 'border-blue-500 bg-blue-50',
    icon: 'text-blue-600',
    text: 'text-blue-900',
    button: 'text-blue-600 hover:bg-blue-100 focus:ring-blue-500',
  },
} as const;

const Alerts: React.FC<Props> = ({ alert, onClose, autoDismissMs = 5000 }) => {
  const { type, message } = alert;
  const Icon = iconMap[type];
  const styles = styleMap[type];

  useEffect(() => {
    const timer = setTimeout(onClose, autoDismissMs);
    return () => clearTimeout(timer);
  }, [onClose, autoDismissMs]);

  return (
    <div
      className={`mx-auto mb-6 w-full max-w-3xl rounded-md border-l-4 ${styles.container} p-4 shadow-sm`}
      role="alert"
    >
      <div className="flex">
        <div className="flex-shrink-0">
          <Icon className={`h-5 w-5 ${styles.icon}`} aria-hidden="true" />
        </div>
        <div className={`ml-3 flex-1 text-sm leading-5 ${styles.text}`}>{message}</div>
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex rounded-md p-1.5 transition focus:outline-none focus:ring-2 focus:ring-offset-2 ${styles.button}`}
        >
          <span className="sr-only">Close</span>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default Alerts;