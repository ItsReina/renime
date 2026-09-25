import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClient } from "./supabase-server";

export interface CommentRow {
  id: string;
  episode_id: string;
  anime_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  is_edited: boolean;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_avatar: string | null;
  like_count: number;
  liked_by_me: boolean;
}

export const getEpisodeComments = createServerFn({ method: "GET" })
  .validator((input: { episodeId: string }) => input)
  .handler(async ({ data }): Promise<CommentRow[]> => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: comments, error } = await supabase
      .from("episode_comments")
      .select("*")
      .eq("episode_id", data.episodeId)
      .eq("is_deleted", false)
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);
    if (!comments || comments.length === 0) return [];

    const userIds = [...new Set(comments.map((c) => c.user_id))];
    const commentIds = comments.map((c) => c.id);

    const [{ data: profiles }, { data: likes }] = await Promise.all([
      supabase.from("profiles").select("id, display_name, avatar_url").in("id", userIds),
      supabase.from("comment_likes").select("comment_id, user_id").in("comment_id", commentIds),
    ]);

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    const likeCounts = new Map<string, number>();
    const likedByMe = new Set<string>();
    for (const like of likes ?? []) {
      likeCounts.set(like.comment_id, (likeCounts.get(like.comment_id) ?? 0) + 1);
      if (user && like.user_id === user.id) likedByMe.add(like.comment_id);
    }

    return comments.map((c) => {
      const profile = profileMap.get(c.user_id);
      return {
        id: c.id,
        episode_id: c.episode_id,
        anime_id: c.anime_id,
        user_id: c.user_id,
        parent_id: c.parent_id,
        content: c.content,
        is_edited: c.is_edited,
        created_at: c.created_at,
        updated_at: c.updated_at,
        author_name: profile?.display_name ?? "Penonton",
        author_avatar: profile?.avatar_url ?? null,
        like_count: likeCounts.get(c.id) ?? 0,
        liked_by_me: likedByMe.has(c.id),
      };
    });
  });

export const postEpisodeComment = createServerFn({ method: "POST" })
  .validator(
    (input: { episodeId: string; animeId: string; content: string; parentId?: string }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk untuk berkomentar");

    const content = data.content.trim().slice(0, 1000);
    if (!content) throw new Error("Komentar tidak boleh kosong");

    const { data: comment, error } = await supabase
      .from("episode_comments")
      .insert({
        episode_id: data.episodeId,
        anime_id: data.animeId,
        user_id: user.id,
        parent_id: data.parentId ?? null,
        content,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return comment;
  });

export const updateEpisodeComment = createServerFn({ method: "POST" })
  .validator((input: { commentId: string; content: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const content = data.content.trim().slice(0, 1000);
    if (!content) throw new Error("Komentar tidak boleh kosong");

    const { error } = await supabase
      .from("episode_comments")
      .update({ content, is_edited: true })
      .eq("id", data.commentId)
      .eq("user_id", user.id);

    if (error) throw new Error(error.message);
    return { success: true };
  });

export const deleteEpisodeComment = createServerFn({ method: "POST" })
  .validator((input: { commentId: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const { error } = await supabase
      .from("episode_comments")
      .update({ is_deleted: true, content: "" })
      .eq("id", data.commentId)
      .eq("user_id", user.id);

    if (error) throw new Error(error.message);
    return { success: true };
  });

export const toggleCommentLike = createServerFn({ method: "POST" })
  .validator((input: { commentId: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk untuk menyukai komentar");

    const { data: existing } = await supabase
      .from("comment_likes")
      .select("id")
      .eq("comment_id", data.commentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      await supabase.from("comment_likes").delete().eq("id", existing.id);
      return { liked: false };
    }

    await supabase.from("comment_likes").insert({ comment_id: data.commentId, user_id: user.id });
    return { liked: true };
  });
