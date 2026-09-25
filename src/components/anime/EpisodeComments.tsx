import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  getEpisodeComments,
  postEpisodeComment,
  updateEpisodeComment,
  deleteEpisodeComment,
  toggleCommentLike,
  type CommentRow,
} from "@/lib/comments.functions";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { cn } from "@/lib/utils";
import {
  MessageCircle,
  Heart,
  Reply,
  Pencil,
  Trash2,
  Send,
  X,
  Check,
  Loader2,
  ChevronDown,
} from "lucide-react";

interface CurrentUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

function formatRelativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin}m`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}j`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}h`;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(iso));
}

function Avatar({ name, avatarUrl, size = 32 }: { name: string; avatarUrl: string | null; size?: number }) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-primary/30 to-primary/10 ring-1 ring-border/60"
      style={{ width: size, height: size }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-bold text-primary"
          style={{ fontSize: size * 0.4 }}
        >
          {name.charAt(0).toUpperCase()}
        </div>
      )}
    </div>
  );
}

function CommentComposer({
  currentUser,
  onSubmit,
  placeholder,
  autoFocus = false,
  initialValue = "",
  submitLabel,
  onCancel,
  compact = false,
}: {
  currentUser: CurrentUser;
  onSubmit: (value: string) => Promise<void>;
  placeholder: string;
  autoFocus?: boolean;
  initialValue?: string;
  submitLabel?: string;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFocused, setIsFocused] = useState(autoFocus);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || isSubmitting) return;
    setIsSubmitting(true);
    await onSubmit(value.trim());
    setIsSubmitting(false);
    setValue("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-start gap-2.5">
      {!compact ? <Avatar name={currentUser.displayName} avatarUrl={currentUser.avatarUrl} size={32} /> : null}
      <div className="min-w-0 flex-1 space-y-2">
        <div
          className={cn(
            "rounded-2xl border bg-secondary/30 transition-all duration-200",
            isFocused ? "border-primary/50 bg-secondary/50 shadow-sm" : "border-border/60",
          )}
        >
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => !value && setIsFocused(false)}
            placeholder={placeholder}
            rows={isFocused || value ? 2 : 1}
            autoFocus={autoFocus}
            maxLength={1000}
            className="w-full resize-none bg-transparent px-3.5 py-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-hidden"
          />
        </div>

        <AnimatePresence>
          {isFocused || value ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.15 }}
              className="flex items-center justify-end gap-2 overflow-hidden"
            >
              {onCancel ? (
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                >
                  Batal
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!value.trim() || isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40 disabled:hover:bg-primary cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                <span>{submitLabel ?? "Kirim"}</span>
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </form>
  );
}

function CommentItem({
  comment,
  currentUser,
  onLike,
  onReplyToggle,
  onEdit,
  onDelete,
  isReplyOpen,
  isReply = false,
}: {
  comment: CommentRow;
  currentUser: CurrentUser | null;
  onLike: (id: string) => void;
  onReplyToggle: (id: string) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  isReplyOpen: boolean;
  isReply?: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(comment.content);
  const [isHovered, setIsHovered] = useState(false);
  const isMine = currentUser?.id === comment.user_id;

  const handleSaveEdit = () => {
    if (!editValue.trim()) return;
    onEdit(comment.id, editValue.trim());
    setIsEditing(false);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="group/comment flex gap-2.5"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Avatar name={comment.author_name} avatarUrl={comment.author_avatar} size={isReply ? 26 : 32} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[13px] font-bold text-foreground">{comment.author_name}</span>
          <span className="text-[11px] text-muted-foreground">{formatRelativeTime(comment.created_at)}</span>
          {comment.is_edited ? <span className="text-[10px] text-muted-foreground/70">diedit</span> : null}
        </div>

        {isEditing ? (
          <div className="mt-1.5 space-y-2">
            <textarea
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              rows={2}
              autoFocus
              className="w-full resize-none rounded-xl border border-primary/50 bg-secondary/30 px-3 py-2 text-[13px] text-foreground focus:outline-hidden"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground cursor-pointer"
              >
                <Check className="h-3 w-3" />
                Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setEditValue(comment.content);
                }}
                className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-foreground/90">
            {comment.content}
          </p>
        )}

        {!isEditing ? (
          <div className="mt-1.5 flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => onLike(comment.id)}
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-bold transition-all active:scale-90 cursor-pointer",
                comment.liked_by_me ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Heart className={cn("h-3.5 w-3.5 transition-transform", comment.liked_by_me && "fill-current scale-110")} />
              {comment.like_count > 0 ? <span>{comment.like_count}</span> : null}
            </button>

            {!isReply ? (
              <button
                type="button"
                onClick={() => onReplyToggle(comment.id)}
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer",
                  isReplyOpen ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Reply className="h-3.5 w-3.5" />
                Balas
              </button>
            ) : null}

            <AnimatePresence>
              {isMine && isHovered ? (
                <motion.div
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.12 }}
                  className="flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(comment.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

export function EpisodeComments({ episodeId, animeId }: { episodeId: string; animeId: string }) {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [openReplyFor, setOpenReplyFor] = useState<string | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(6);

  const loadComments = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await getEpisodeComments({ data: { episodeId } });
      setComments(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat komentar");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", data.user.id)
        .single();
      setCurrentUser({
        id: data.user.id,
        displayName: profile?.display_name ?? "Kamu",
        avatarUrl: profile?.avatar_url ?? null,
      });
    });

    loadComments();
    setVisibleCount(6);
    setExpandedThreads(new Set());
    setOpenReplyFor(null);
  }, [episodeId]);

  const topLevel = useMemo(() => comments.filter((c) => !c.parent_id), [comments]);
  const repliesFor = (id: string) => comments.filter((c) => c.parent_id === id);

  const handlePost = async (content: string, parentId?: string) => {
    await postEpisodeComment({ data: { episodeId, animeId, content, parentId } });
    if (parentId) {
      setExpandedThreads((prev) => new Set(prev).add(parentId));
      setOpenReplyFor(null);
    }
    await loadComments();
  };

  const handleLike = async (commentId: string) => {
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, liked_by_me: !c.liked_by_me, like_count: c.like_count + (c.liked_by_me ? -1 : 1) }
          : c,
      ),
    );
    await toggleCommentLike({ data: { commentId } });
  };

  const handleEdit = async (commentId: string, content: string) => {
    setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, content, is_edited: true } : c)));
    await updateEpisodeComment({ data: { commentId, content } });
  };

  const handleDelete = async (commentId: string) => {
    setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
    await deleteEpisodeComment({ data: { commentId } });
  };

  const toggleThread = (id: string) => {
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleTopLevel = topLevel.slice(0, visibleCount);
  const hasMore = topLevel.length > visibleCount;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-4 w-4 text-primary" />
        <h2 className="font-display text-sm font-bold text-foreground">Komentar</h2>
        {comments.length > 0 ? (
          <span className="rounded-full bg-secondary/70 px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
            {comments.length}
          </span>
        ) : null}
      </div>

      {currentUser ? (
        <CommentComposer
          currentUser={currentUser}
          placeholder="Bagikan pendapatmu tentang episode ini..."
          onSubmit={(value) => handlePost(value)}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-border/70 px-4 py-3 text-center text-xs text-muted-foreground">
          Masuk untuk ikut berkomentar
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-xs text-muted-foreground">{loadError}</p>
          <button
            type="button"
            onClick={loadComments}
            className="rounded-lg bg-primary px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      ) : topLevel.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          Belum ada komentar. Jadilah yang pertama!
        </p>
      ) : (
        <div className="space-y-5">
          <AnimatePresence initial={false}>
            {visibleTopLevel.map((comment) => {
              const replies = repliesFor(comment.id);
              const isExpanded = expandedThreads.has(comment.id);

              return (
                <motion.div key={comment.id} layout className="space-y-3">
                  <CommentItem
                    comment={comment}
                    currentUser={currentUser}
                    onLike={handleLike}
                    onReplyToggle={(id) => setOpenReplyFor((prev) => (prev === id ? null : id))}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    isReplyOpen={openReplyFor === comment.id}
                  />

                  <AnimatePresence>
                    {openReplyFor === comment.id && currentUser ? (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="ml-[42px] overflow-hidden"
                      >
                        <CommentComposer
                          currentUser={currentUser}
                          placeholder={`Balas ${comment.author_name}...`}
                          autoFocus
                          submitLabel="Balas"
                          compact
                          onCancel={() => setOpenReplyFor(null)}
                          onSubmit={(value) => handlePost(value, comment.id)}
                        />
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  {replies.length > 0 ? (
                    <div className="ml-[42px] space-y-3">
                      {!isExpanded ? (
                        <button
                          type="button"
                          onClick={() => toggleThread(comment.id)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                        >
                          <span className="h-px w-6 bg-primary/40" />
                          Lihat {replies.length} balasan
                        </button>
                      ) : (
                        <>
                          {replies.map((reply) => (
                            <CommentItem
                              key={reply.id}
                              comment={reply}
                              currentUser={currentUser}
                              onLike={handleLike}
                              onReplyToggle={() => {}}
                              onEdit={handleEdit}
                              onDelete={handleDelete}
                              isReplyOpen={false}
                              isReply
                            />
                          ))}
                          <button
                            type="button"
                            onClick={() => toggleThread(comment.id)}
                            className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            Sembunyikan balasan
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {hasMore ? (
            <button
              type="button"
              onClick={() => setVisibleCount((v) => v + 10)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              Muat komentar lainnya
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
