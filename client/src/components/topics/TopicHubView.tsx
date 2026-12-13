import React, { useState, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Sparkles,
  Folder,
  FolderPlus,
  Trash2,
  Edit2,
  Check,
  AlertCircle,
  BookOpen,
  Layers,
  Loader2,
} from 'lucide-react';
import { Topic } from '../../types';
import { topicsApi } from '../../services/api';
import { DeleteTopicConfirmModal } from './DeleteTopicConfirmModal';

gsap.registerPlugin(useGSAP);

interface TopicHubViewProps {
  topics: Topic[];
  loading?: boolean;
  onTopicsUpdated: () => void;
  onSelectTopicForWords: (topicId: string) => void;
}

export const TopicHubView: React.FC<TopicHubViewProps> = ({
  topics,
  loading: topicsLoading = false,
  onTopicsUpdated,
  onSelectTopicForWords,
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

  // Refs for GSAP Animations
  const containerRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power2.out', force3D: true, overwrite: 'auto' } });

        tl.fromTo(
          '.topic-hub-header',
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: 0.22, clearProps: 'transform' },
        ).fromTo(
          '.topic-hub-form',
          { autoAlpha: 0, y: 12 },
          { autoAlpha: 1, y: 0, duration: 0.24, clearProps: 'transform' },
          '-=0.16',
        );

        const cardNodeList = containerRef.current?.querySelectorAll('.topic-card-item');
        const cards = cardNodeList ? Array.from(cardNodeList).slice(0, 18) : [];
        if (cards.length > 0) {
          tl.fromTo(
            cards,
            { autoAlpha: 0, y: 10 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.22,
              stagger: { each: 0.02, amount: 0.16 },
              ease: 'power2.out',
              clearProps: 'transform',
            },
            '-=0.14',
          );
        }
      });
      return () => mm.revert();
    },
    { scope: containerRef },
  );

  // Animate topic cards when topic count changes (after create / delete)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const cardNodeList = containerRef.current?.querySelectorAll('.topic-card-item');
        const cards = cardNodeList ? Array.from(cardNodeList).slice(0, 18) : [];
        if (cards.length > 0) {
          gsap.fromTo(
            cards,
            { autoAlpha: 0, y: 8 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.2,
              stagger: { each: 0.018, amount: 0.14 },
              ease: 'power2.out',
              force3D: true,
              overwrite: 'auto',
              clearProps: 'transform',
            },
          );
        } else {
          const emptyBox = containerRef.current?.querySelector('.topic-empty-state');
          if (emptyBox) {
            gsap.fromTo(
              emptyBox,
              { autoAlpha: 0, y: 8 },
              {
                autoAlpha: 1,
                y: 0,
                duration: 0.22,
                ease: 'power2.out',
                force3D: true,
                overwrite: 'auto',
                clearProps: 'transform',
              },
            );
          }
        }
      });
      return () => mm.revert();
    },
    { dependencies: [topics.length, topicsLoading], scope: containerRef },
  );

  // Animate error banner when it appears
  useGSAP(
    () => {
      if (!error) return;
      gsap.fromTo(
        '.topic-error-banner',
        { autoAlpha: 0, y: -6 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.2,
          ease: 'power2.out',
          force3D: true,
          overwrite: 'auto',
          clearProps: 'transform',
        },
      );
    },
    { dependencies: [error], scope: containerRef },
  );

  const animateFormHighlight = contextSafe(() => {
    if (!formRef.current) return;
    gsap.fromTo(
      formRef.current,
      { y: -4 },
      { y: 0, duration: 0.22, ease: 'power2.out', force3D: true, overwrite: 'auto', clearProps: 'transform' },
    );
  });

  const animateDescriptionReveal = contextSafe(() => {
    if (!descriptionRef.current) return;
    gsap.fromTo(
      descriptionRef.current,
      { autoAlpha: 0.5, y: 4 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.2,
        ease: 'power2.out',
        force3D: true,
        overwrite: 'auto',
        clearProps: 'transform',
      },
    );
  });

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
      animateDescriptionReveal();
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
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    animateFormHighlight();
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
    <div ref={containerRef} className="space-y-6">
      {/* View Header */}
      <div className="topic-hub-header glass-panel rounded-3xl p-6 border border-white/60 dark:border-white/10 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Quản lý Chủ đề Từ vựng
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Phân loại từ vựng theo lĩnh vực, sở thích hoặc mục tiêu ôn luyện
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Topic Form */}
      <form
        ref={formRef}
        onSubmit={handleSave}
        className="topic-hub-form glass-panel rounded-3xl p-6 border border-white/60 dark:border-white/10 shadow-lg space-y-4"
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
              {editingId ? 'Chỉnh sửa chủ đề' : 'Tạo chủ đề mới'}
            </h3>
          </div>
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

        {error && (
          <div className="topic-error-banner p-3 bg-rose-500/10 border border-rose-500/25 rounded-2xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-normal text-slate-600 dark:text-zinc-400 mb-1.5">
            Tên chủ đề <span className="text-rose-500 font-semibold ml-0.5">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="Ví dụ: Công nghệ & AI, IELTS Speaking, Du lịch..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-2.5 text-sm bg-white/70 dark:bg-zinc-950/60 rounded-xl border border-slate-300/80 dark:border-white/10 text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 backdrop-blur-md transition-all placeholder-slate-400 dark:placeholder-zinc-600"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-normal text-slate-600 dark:text-zinc-400">
              Mô tả phạm vi chủ đề
            </label>
            <button
              type="button"
              onClick={handleAiSuggest}
              disabled={aiLoading || !name.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-normal text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{aiLoading ? 'AI đang tạo mô tả...' : 'AI gợi ý mô tả'}</span>
            </button>
          </div>
          <textarea
            ref={descriptionRef}
            rows={2}
            placeholder="Tóm tắt nội dung các từ vựng thuộc chủ đề này (hoặc bấm AI gợi ý)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-4 py-2.5 text-xs bg-white/70 dark:bg-zinc-950/60 rounded-xl border border-slate-300/80 dark:border-white/10 text-slate-900 dark:text-zinc-200 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 backdrop-blur-md transition-all placeholder-slate-400 dark:placeholder-zinc-600"
          />
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white text-xs font-normal rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-md shadow-sky-600/25"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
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

      {/* Topics Grid */}
      <div>
        <h3 className="text-xs font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-3 px-1">
          Danh sách chủ đề ({topicsLoading ? '...' : topics.length})
        </h3>

        {topicsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`topic-skeleton-${idx}`}
                className="glass-card rounded-2xl p-5 border border-white/60 dark:border-white/10 flex flex-col justify-between shadow-sm animate-pulse"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-4 w-32 rounded-md bg-slate-200/90 dark:bg-zinc-800" />
                    <div className="h-5 w-14 rounded-lg bg-slate-200/80 dark:bg-zinc-800" />
                  </div>
                  <div className="space-y-2 mb-4">
                    <div className="h-3 w-full rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                    <div className="h-3 w-4/5 rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="h-4 w-24 rounded-md bg-sky-500/20 dark:bg-sky-900/30" />
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                    <div className="w-6 h-6 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : topics.length === 0 ? (
          <div className="topic-empty-state glass-panel rounded-3xl p-12 text-center text-slate-400 dark:text-zinc-500">
            Chưa có chủ đề nào. Hãy nhập tên và tạo chủ đề đầu tiên ở form phía trên!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topics.map((t) => (
              <div
                key={t.id}
                className="topic-card-item glass-card rounded-2xl p-5 border border-white/60 dark:border-white/10 hover:border-sky-400/50 dark:hover:border-sky-500/40 transition-all flex flex-col justify-between shadow-sm hover:shadow-md group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-slate-900 dark:text-zinc-100">
                        {t.name}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 text-[11px] font-normal bg-white/80 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 rounded-lg">
                      {t._count?.words || 0} từ
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-3 leading-relaxed mb-4">
                    {t.description || 'Chưa có mô tả cho chủ đề này.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTopicForWords(t.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-normal text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Xem từ vựng</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEdit(t)}
                      className="p-1.5 text-slate-400 dark:text-zinc-400 hover:text-sky-600 dark:hover:text-sky-400 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Chỉnh sửa chủ đề"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenDeleteModal(t)}
                      className="p-1.5 text-slate-400 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Xóa chủ đề"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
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
