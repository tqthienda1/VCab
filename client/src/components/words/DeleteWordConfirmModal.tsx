import React from 'react';
import { Layers, BookOpen } from 'lucide-react';
import { Word } from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface DeleteWordConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  word: Word | null;
  loading?: boolean;
  error?: string | null;
}

export const DeleteWordConfirmModal: React.FC<DeleteWordConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  word,
  loading = false,
  error = null,
}) => {
  if (!isOpen || !word) return null;

  // Count associated meanings and examples so the user knows the deletion impact
  const meaningsCount = Array.isArray(word.meanings) && word.meanings.length > 0 ? word.meanings.length : 1;
  const examplesCount = Array.isArray(word.examples) ? word.examples.length : 0;

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title="Xác nhận xóa từ vựng"
      description="Bạn có chắc chắn muốn xóa vĩnh viễn từ vựng này khỏi kho lưu trữ cá nhân?"
      confirmText="Xóa từ vựng"
      confirmVariant="danger"
      loading={loading}
      error={error}
    >
      {/* Preview card for the word to be deleted */}
      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {word.word}
            </span>
            {word.phonetic && (
              <span className="text-xs font-mono text-slate-600 dark:text-zinc-400 px-2 py-0.5 rounded-md bg-white/80 dark:bg-zinc-900 border border-slate-200/80 dark:border-white/10">
                {word.phonetic}
              </span>
            )}
            <span className="text-[11px] font-normal px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
              {word.partOfSpeech || 'noun'}
            </span>
          </div>
        </div>

        {/* Primary meaning */}
        <div className="text-xs text-slate-700 dark:text-zinc-300 font-medium line-clamp-2">
          {word.meaningVi || '(Chưa có nghĩa tiếng Việt)'}
        </div>

        {/* Associated data statistics (Data impact preview) */}
        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60 dark:border-white/5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
            <Layers className="w-3 h-3 text-sky-500" />
            {meaningsCount} tầng nghĩa
          </span>
          <span className="text-slate-300 dark:text-zinc-700">•</span>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
            <BookOpen className="w-3 h-3 text-sky-500" />
            {examplesCount} câu ví dụ phụ
          </span>
        </div>
      </div>
    </ConfirmDialog>
  );
};
