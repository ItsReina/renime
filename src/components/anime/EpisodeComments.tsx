import { useEffect, useMemo, useState } from "react";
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
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(iso));
}

function CommentAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  return (
    <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-secondary">
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-muted-foreground">
          {name.charAt(0).toUpperCase()}
        </div>
      )}
    </div>
  );
}

function CommentItem({
  comment,
  currentUser,
  onLike,
  onReply,
  onEdit,
  onDelete,
  isReply = false,
}: {
  comment: CommentRow;
  currentUser: CurrentUser | null;
  onLike: (id: string) => void;
  onReply: (comment: CommentRow) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  isReply?: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(comment.content);
  const isMine = currentUser?.id === comment.user_id;

  const handleSaveEdit = () => {
    if (!editValue.trim()) return;
    onEdit(comment.id, editValue.trim());
    setIsEditing(false);
  };

  return (
    <div className={cn("flex gap-2.5", isReply && "ml-9")}>
      <CommentAvatar name={comment.author_name} avatarUrl={comment.author_avatar} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="rounded-2xl bg-secondary/50 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-bold text-foreground">{comment.author_name}</p>
            {comment.is_edited ? <span className="text-[10px] text-muted-foreground">(diedit)</span> : null}
          </div>

          {isEditing ? (
            <div className="mt-1.5 space-y-2">
              <textarea
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                rows={2}
                className="w-full resize-none rounded-lg border border-border/80 bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary/60 focus:outline-hidden"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-border/80 px-2.5 py-1 text-[11px] font-semibold text-foreground cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-line break-words text-xs text-foreground">{comment.content}</p>
          )}
        </div>

        <div className="flex items-center gap-3 px-1 text-[11px] text-muted-foreground">
          <span>{formatRelativeTime(comment.created_at)}</span>
          <button
            type="button"
            onClick={() => onLike(comment.id)}
            className={cn(
              "inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer",
              comment.liked_by_me ? "text-primary" : "hover:text-foreground",
            )}
          >
            <Heart className={cn("h-3 w-3", comment.liked_by_me && "fill-current")} />
            <span>{comment.like_count > 0 ? comment.like_count : "Suka"}</span>
          </button>
          {!isReply ? (
            <button
              type="button"
              onClick={() => onReply(comment)}
              className="inline-flex items-center gap-1 font-semibold hover:text-foreground cursor-pointer"
            >
              <Reply className="h-3 w-3" />
              <span>Balas</span>
            </button>
          ) : null}
          {isMine && !isEditing ? (
            <>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1 font-semibold hover:text-foreground cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(comment.id)}
                className="inline-flex items-center gap-1 font-semibold hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>Hapus</span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EpisodeComments({ episodeId, animeId }: { episodeId: string; animeId: string }) {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [newComment, setNewComment] = useState("");
  const [replyTarget, setReplyTarget] = useState<CommentRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
  }, [episodeId]);

  const topLevel = useMemo(() => comments.filter((c) => !c.parent_id), [comments]);
  const repliesFor = (id: string) => comments.filter((c) => c.parent_id === id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !currentUser || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await postEpisodeComment({
        data: {
          episodeId,
          animeId,
          content: newComment,
          parentId: replyTarget?.id,
        },
      });
      setNewComment("");
      setReplyTarget(null);
      await loadComments();
    } finally {
      setIsSubmitting(false);
    }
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

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-4">
      <h2 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-foreground">
        <MessageCircle className="h-4.5 w-4.5 text-primary" />
        <span>Komentar Episode ({comments.length})</span>
      </h2>

      {currentUser ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          {replyTarget ? (
            <div className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-1.5 text-xs text-muted-foreground">
              <span>
                Membalas <span className="font-semibold text-foreground">{replyTarget.author_name}</span>
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          <div className="flex items-start gap-2.5">
            <CommentAvatar name={currentUser.displayName} avatarUrl={currentUser.avatarUrl} />
            <div className="flex flex-1 items-end gap-2">
              <textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={replyTarget ? "Tulis balasan..." : "Tulis komentar tentang episode ini..."}
                rows={1}
                maxLength={1000}
                className="h-10 flex-1 resize-none rounded-xl border border-border/80 bg-secondary/40 px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={!newComment.trim() || isSubmitting}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-dashed border-border/80 p-4 text-center text-xs text-muted-foreground">
          Masuk terlebih dahulu untuk ikut berkomentar.
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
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
        <p className="py-6 text-center text-xs text-muted-foreground">
          Belum ada komentar. Jadilah yang pertama berkomentar!
        </p>
      ) : (
        <div className="space-y-4">
          {topLevel.map((comment) => (
            <div key={comment.id} className="space-y-3">
              <CommentItem
                comment={comment}
                currentUser={currentUser}
                onLike={handleLike}
                onReply={setReplyTarget}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
              {repliesFor(comment.id).map((reply) => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  currentUser={currentUser}
                  onLike={handleLike}
                  onReply={setReplyTarget}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  isReply
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
