import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItemData {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title?: string;
  message: string;
  duration?: number;
}

interface ToastContainerProps {
  toasts: ToastItemData[];
  onDismiss: (id: string) => void;
}

const ToastItem: React.FC<{
  toast: ToastItemData;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  const [isClosing, setIsClosing] = useState(false);
  const [progress, setProgress] = useState(100);

  const duration = toast.duration || 3500;

  useEffect(() => {
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        handleClose();
      }
    }, 20);

    return () => clearInterval(interval);
  }, [duration]);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onDismiss(toast.id);
    }, 250);
  };

  const getStyle = () => {
    switch (toast.type) {
      case 'success':
        return {
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />,
          border: 'border-emerald-500/30',
          bg: 'bg-emerald-50/90 dark:bg-emerald-950/80',
          bar: 'bg-emerald-500',
          title: 'text-emerald-900 dark:text-emerald-200',
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />,
          border: 'border-amber-500/30',
          bg: 'bg-amber-50/90 dark:bg-amber-950/80',
          bar: 'bg-amber-500',
          title: 'text-amber-900 dark:text-amber-200',
        };
      case 'error':
        return {
          icon: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />,
          border: 'border-rose-500/30',
          bg: 'bg-rose-50/90 dark:bg-rose-950/80',
          bar: 'bg-rose-500',
          title: 'text-rose-900 dark:text-rose-200',
        };
      case 'info':
      default:
        return {
          icon: <Info className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />,
          border: 'border-sky-500/30',
          bg: 'bg-sky-50/90 dark:bg-sky-950/80',
          bar: 'bg-sky-500',
          title: 'text-sky-900 dark:text-sky-200',
        };
    }
  };

  const style = getStyle();

  return (
    <div
      role="alert"
      className={`relative w-80 sm:w-96 rounded-2xl p-4 shadow-xl backdrop-blur-xl border ${style.border} ${style.bg} transition-all duration-250 ease-out flex gap-3 overflow-hidden ${
        isClosing
          ? 'opacity-0 translate-x-8 scale-95'
          : 'opacity-100 translate-x-0 scale-100 animate-in fade-in slide-in-from-top-4'
      }`}
    >
      {style.icon}
      <div className="flex-1 min-w-0 pr-4">
        {toast.title && (
          <h4 className={`text-xs font-bold leading-tight mb-1 ${style.title}`}>
            {toast.title}
          </h4>
        )}
        <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed font-normal">
          {toast.message}
        </p>
      </div>

      <button
        type="button"
        onClick={handleClose}
        aria-label="Đóng thông báo"
        className="absolute top-3.5 right-3 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      {/* Progress Bar */}
      <div
        className={`absolute bottom-0 left-0 h-1 transition-all duration-75 ${style.bar}`}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return createPortal(
    <div
      aria-live="polite"
      className="fixed top-5 right-5 z-9999 flex flex-col gap-2.5 pointer-events-auto max-w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>,
    document.body,
  );
};
