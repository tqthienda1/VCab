import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Folder,
  FolderPlus,
  Trash2,
  Edit2,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Topic } from '../../types';
import { topicsApi } from '../../services/api';
import { DeleteTopicConfirmModal } from './DeleteTopicConfirmModal';

interface TopicManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  topics: Topic[];
  onTopicsUpdated: () => void;
}

export const TopicManagerModal: React.FC<TopicManagerModalProps> = ({
  isOpen,
  onClose,
  topics,
  onTopicsUpdated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // State for DeleteTopicConfirmModal
  const [deletingTopic, setDeletingTopic] = useState<Topic | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAiSuggest = async () => {
    if (!name.trim()) {
      setError('Vui lòng nhập tên chủ đề trước để AI gợi ý mô tả.');
      return;
    }
    setError(null);
    setAiLoading(true);
    try {
      const res = await topicsApi.suggestDescription(name);
      setDescription(res.description);
    } catch (err: any) {
      setError(err.message || 'Không thể lấy gợi ý từ AI lúc này');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setLoading(true);

    try {
      if (editingId) {
        await topicsApi.update(editingId, { name, description });
      } else {
        await topicsApi.create({ name, description });
      }
      resetForm();
      onTopicsUpdated();
    } catch (err: any) {
      setError(err.message || 'Lỗi khi lưu chủ đề');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (topic: Topic) => {
    setEditingId(topic.id);
    setName(topic.name);
    setDescription(topic.description || '');
  };

  const handleOpenDeleteModal = (topic: Topic) => {
    setDeletingTopic(topic);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTopic) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await topicsApi.delete(deletingTopic.id);
      if (editingId === deletingTopic.id) resetForm();
      setDeletingTopic(null);
      onTopicsUpdated();
    } catch (err: any) {
      setDeleteError(err.message || 'Lỗi khi xóa chủ đề');
    } finally {
      setDeleteLoading(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-200 dark:border-zinc-800/80 flex items-center justify-between bg-slate-50/70 dark:bg-zinc-950/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Quản lý Chủ đề Từ vựng</h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Tạo mới, chỉnh sửa và nhận gợi ý mô tả thông minh từ AI</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Create / Edit topic form */}
          <form onSubmit={handleSave} className="p-4.5 bg-slate-50 dark:bg-zinc-950/70 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                {editingId ? 'Chỉnh sửa chủ đề' : 'Thêm chủ đề mới'}
              </h4>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white font-normal cursor-pointer"
                >
                  Hủy chỉnh sửa
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-normal text-slate-600 dark:text-zinc-400 mb-1">
                Tên chủ đề <span className="text-rose-500 font-semibold ml-0.5">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ví dụ: IELTS Writing, Công nghệ & IT..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-zinc-900 rounded-xl border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-normal text-slate-600 dark:text-zinc-400">Dòng mô tả chủ đề</label>
                <button
                  type="button"
                  onClick={handleAiSuggest}
                  disabled={aiLoading || !name.trim()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-normal text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800/60 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiLoading ? 'AI đang tạo...' : 'AI gợi ý mô tả'}</span>
                </button>
              </div>
              <textarea
                rows={2}
                placeholder="Mô tả tóm tắt phạm vi từ vựng thuộc chủ đề này (hoặc bấm AI gợi ý)..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white dark:bg-zinc-900 rounded-xl border border-slate-300 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 focus:outline-hidden focus:border-sky-500"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={loading || !name.trim()}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white text-xs font-normal rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>
                  {loading
                    ? editingId
                      ? 'Đang cập nhật...'
                      : 'Đang tạo...'
                    : editingId
                    ? 'Cập nhật chủ đề'
                    : 'Tạo chủ đề'}
                </span>
              </button>
            </div>
          </form>

          {/* Existing topics list */}
          <div>
            <h4 className="text-xs font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-3">
              Chủ đề hiện có ({topics.length})
            </h4>

            {topics.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-zinc-500 italic text-center py-6">
                Chưa có chủ đề nào. Hãy tạo chủ đề đầu tiên ở form phía trên!
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {topics.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 bg-slate-50 dark:bg-zinc-950/60 rounded-2xl border border-slate-200 dark:border-zinc-800/90 hover:border-slate-300 dark:hover:border-zinc-700 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <Folder className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                          <span className="font-bold text-sm text-slate-900 dark:text-zinc-100">{t.name}</span>
                        </div>
                        <span className="px-2 py-0.5 text-[10px] font-normal bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 rounded-md">
                          {t._count?.words || 0} từ
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {t.description || 'Chưa có mô tả'}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1 mt-3 pt-2 border-t border-slate-200 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => handleEdit(t)}
                        className="p-1.5 text-slate-400 dark:text-zinc-400 hover:text-sky-600 dark:hover:text-sky-400 rounded-lg hover:bg-slate-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Chỉnh sửa"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenDeleteModal(t)}
                        className="p-1.5 text-slate-400 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Xóa chủ đề"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Topic deletion confirmation modal */}
      <DeleteTopicConfirmModal
        isOpen={Boolean(deletingTopic)}
        onClose={() => {
          if (!deleteLoading) setDeletingTopic(null);
        }}
        onConfirm={handleConfirmDelete}
        topic={deletingTopic}
        loading={deleteLoading}
        error={deleteError}
      />
    </div>
  );
};
