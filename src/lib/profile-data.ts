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
