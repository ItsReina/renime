import { getSupabaseBrowserClient } from "./supabase-client";

export interface DbWatchlistItem {
  anime_id: string;
  title: string;
  poster: string | null;
  status: "watching" | "plan" | "completed";
  added_at: string;
}

export interface DbHistoryItem {
  episode_id: string;
  anime_id: string;
  anime_title: string;
  episode_title: string | null;
  poster: string | null;
  watched_at: string;
}

export interface DbSubscriptionItem {
  anime_id: string;
  anime_title: string;
  subscribed_at: string;
}

export async function fetchProfileStats(userId: string) {
  const supabase = getSupabaseBrowserClient();

  const [watchlistRes, historyRes, subsRes] = await Promise.all([
    supabase
      .from("watchlist")
      .select("anime_id, title, poster, status, added_at")
      .eq("user_id", userId)
      .order("added_at", { ascending: false }),
    supabase
      .from("history")
      .select("episode_id, anime_id, anime_title, episode_title, poster, watched_at")
      .eq("user_id", userId)
      .order("watched_at", { ascending: false })
      .limit(50),
    supabase
      .from("subscriptions")
      .select("anime_id, anime_title, subscribed_at")
      .eq("user_id", userId)
      .order("subscribed_at", { ascending: false }),
  ]);

  return {
    watchlist: (watchlistRes.data ?? []) as DbWatchlistItem[],
    history: (historyRes.data ?? []) as DbHistoryItem[],
    subscriptions: (subsRes.data ?? []) as DbSubscriptionItem[],
  };
}

export async function removeWatchlistItem(userId: string, animeId: string) {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("watchlist").delete().eq("user_id", userId).eq("anime_id", animeId);
}

export async function removeSubscriptionItem(userId: string, animeId: string) {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("subscriptions").delete().eq("user_id", userId).eq("anime_id", animeId);
}

export async function updateProfile(userId: string, updates: { display_name?: string; username?: string }) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.from("profiles").update(updates).eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function updateWatchlistStatus(userId: string, animeId: string, status: "watching" | "plan" | "completed") {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("watchlist").update({ status }).eq("user_id", userId).eq("anime_id", animeId);
}

export async function removeHistoryItem(userId: string, episodeId: string) {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("history").delete().eq("user_id", userId).eq("episode_id", episodeId);
}

export async function clearAllHistory(userId: string) {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("history").delete().eq("user_id", userId);
}

export function exportWatchlistJson(items: DbWatchlistItem[]) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: "renime",
      items: items.map((i) => ({
        animeId: i.anime_id,
        title: i.title,
        poster: i.poster,
        status: i.status,
      })),
    },
    null,
    2,
  );
}

export async function importWatchlistJson(userId: string, text: string): Promise<{ count: number; error?: string }> {
  try {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : null;
    if (!items) return { count: 0, error: "Format berkas tidak valid" };

    const supabase = getSupabaseBrowserClient();
    const rows = items
      .filter((i: { animeId?: string; title?: string }) => i.animeId && i.title)
      .map((i: { animeId: string; title: string; poster?: string | null; status?: string }) => ({
        user_id: userId,
        anime_id: i.animeId,
        title: i.title,
        poster: i.poster ?? null,
        status: (["watching", "plan", "completed"].includes(i.status ?? "") ? i.status : "plan") as
          | "watching"
          | "plan"
          | "completed",
      }));

    if (rows.length === 0) return { count: 0, error: "Tidak ada data anime yang valid di berkas ini" };

    const { error } = await supabase.from("watchlist").upsert(rows, { onConflict: "user_id,anime_id" });
    if (error) return { count: 0, error: error.message };

    return { count: rows.length };
  } catch {
    return { count: 0, error: "Berkas JSON tidak dapat dibaca" };
  }
}

export async function fetchWatchProgress(userId: string, animeId: string) {
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase
    .from("history")
    .select("episode_id, watched_at")
    .eq("user_id", userId)
    .eq("anime_id", animeId)
    .order("watched_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data as { episode_id: string; watched_at: string } | null;
}

export async function fetchWatchedAnimeIds(userId: string, animeIds: string[]) {
  if (animeIds.length === 0) return new Set<string>();
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase
    .from("history")
    .select("anime_id")
    .eq("user_id", userId)
    .in("anime_id", animeIds);

  return new Set((data ?? []).map((d) => d.anime_id));
}

export async function isInWatchlistDb(userId: string, animeId: string) {
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase
    .from("watchlist")
    .select("anime_id")
    .eq("user_id", userId)
    .eq("anime_id", animeId)
    .maybeSingle();
  return Boolean(data);
}

export async function toggleWatchlistDb(userId: string, animeId: string, title: string, poster: string | null) {
  const supabase = getSupabaseBrowserClient();
  const { data: existing } = await supabase
    .from("watchlist")
    .select("anime_id")
    .eq("user_id", userId)
    .eq("anime_id", animeId)
    .maybeSingle();

  if (existing) {
    await supabase.from("watchlist").delete().eq("user_id", userId).eq("anime_id", animeId);
    return false;
  }

  await supabase.from("watchlist").insert({
    user_id: userId,
    anime_id: animeId,
    title,
    poster,
    status: "plan",
  });
  return true;
}

export async function upsertHistory(
  userId: string,
  entry: {
    episodeId: string;
    animeId: string;
    animeTitle: string;
    episodeTitle: string;
    poster: string | null;
  },
) {
  const supabase = getSupabaseBrowserClient();
  await supabase.from("history").upsert(
    {
      user_id: userId,
      episode_id: entry.episodeId,
      anime_id: entry.animeId,
      anime_title: entry.animeTitle,
      episode_title: entry.episodeTitle,
      poster: entry.poster,
      watched_at: new Date().toISOString(),
    },
    { onConflict: "user_id,episode_id" },
  );
}
