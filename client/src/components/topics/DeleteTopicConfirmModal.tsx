import React from 'react';
import { Folder, BookOpen } from 'lucide-react';
import { Topic } from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface DeleteTopicConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  topic: Topic | null;
  loading?: boolean;
  error?: string | null;
}

export const DeleteTopicConfirmModal: React.FC<DeleteTopicConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  topic,
  loading = false,
  error = null,
}) => {
  if (!isOpen || !topic) return null;

  const wordsCount = topic._count?.words || 0;

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title="Xác nhận xóa chủ đề"
      description="Bạn có chắc chắn muốn xóa chủ đề này khỏi hệ thống?"
      confirmText="Xóa chủ đề"
      confirmVariant="danger"
      loading={loading}
      error={error}
    >
      {/* Preview card for the topic to be deleted */}
      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/10 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Folder className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
            {topic.name}
          </span>
        </div>

        {topic.description && (
          <p className="text-xs text-slate-600 dark:text-zinc-300 line-clamp-2 leading-relaxed">
            {topic.description}
          </p>
        )}

        {/* Associated vocabulary statistics */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60 dark:border-white/5">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400">
            <BookOpen className="w-3.5 h-3.5 text-sky-500" />
            <span>Có <strong>{wordsCount}</strong> từ vựng thuộc chủ đề này</span>
          </span>
        </div>
      </div>
    </ConfirmDialog>
  );
};
