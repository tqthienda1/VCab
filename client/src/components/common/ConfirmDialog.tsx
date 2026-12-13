import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { X, Loader2, Trash2, AlertCircle } from 'lucide-react';

gsap.registerPlugin(useGSAP);

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: 'danger' | 'primary' | 'warning';
  confirmIcon?: React.ReactNode;
  loading?: boolean;
  error?: string | null;
  maxWidth?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  confirmVariant = 'danger',
  confirmIcon,
  loading = false,
  error = null,
  maxWidth = 'max-w-md',
}) => {
  const modalRootRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (!isOpen) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power2.out', force3D: true, overwrite: 'auto' } });
        tl.fromTo(
          '.confirm-backdrop',
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.15 },
        ).fromTo(
          '.confirm-panel',
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.2,
            ease: 'power2.out',
            clearProps: 'transform',
          },
          '-=0.1',
        );
      });
      return () => mm.revert();
    },
    { dependencies: [isOpen], scope: modalRootRef },
  );

  useGSAP(
    () => {
      if (!isOpen || !error) return;
      gsap.fromTo(
        '.confirm-error-box',
        { autoAlpha: 0, y: -4 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.18,
          ease: 'power2.out',
          force3D: true,
          overwrite: 'auto',
          clearProps: 'transform',
        },
      );
    },
    { dependencies: [isOpen, error], scope: modalRootRef },
  );

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !loading) {
      onClose();
    }
  };

  const getConfirmButtonClasses = () => {
    switch (confirmVariant) {
      case 'primary':
        return 'bg-sky-600 hover:bg-sky-500 active:scale-95 text-white shadow-md shadow-sky-600/25';
      case 'warning':
        return 'bg-amber-600 hover:bg-amber-500 active:scale-95 text-white shadow-md shadow-amber-600/25';
      case 'danger':
      default:
        return 'bg-rose-600 hover:bg-rose-500 active:scale-95 text-white shadow-md shadow-rose-600/25';
    }
  };

  const defaultIcon = confirmVariant === 'danger' ? <Trash2 className="w-4 h-4" /> : null;
  const iconToRender = confirmIcon !== undefined ? confirmIcon : defaultIcon;

  return createPortal(
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      className="confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-md p-4"
      onClick={() => {
        if (!loading) onClose();
      }}
      onKeyDown={handleKeyDown}
      tabIndex={-1}
    >
      <div
        className={`confirm-panel relative w-full ${maxWidth} bg-white/95 dark:bg-zinc-900/95 backdrop-blur-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-200/80 dark:border-white/10`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-right close button */}
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
          title="Đóng"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Main content */}
        <div className="p-6 space-y-4">
          {/* Error alert if present */}
          {error && (
            <div className="confirm-error-box p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Compact header: title and description without warning icon */}
          <div className="pr-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h3>
            {description && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {description}
              </p>
            )}
          </div>

          {/* Optional preview content slot */}
          {children && <div>{children}</div>}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-zinc-950/40 backdrop-blur-md shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-5 py-2 font-semibold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${getConfirmButtonClasses()}`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                {iconToRender}
                <span>{confirmText}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
