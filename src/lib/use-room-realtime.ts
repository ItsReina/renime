import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "./supabase-client";

export interface RoomMessage {
  id: string;
  room_id: string;
  user_id: string;
  content: string;
  reply_to_id: string | null;
  is_pinned: boolean;
  created_at: string;
}

export interface RoomReactionEvent {
  id: string;
  user_id: string;
  emoji: string;
  authorName?: string;
  createdAtMs: number;
}

export interface RoomState {
  id: string;
  is_playing: boolean;
  playback_seconds: number;
  last_action: string;
  last_synced_at: string;
  episode_id: string;
  episode_title: string | null;
}

export interface RoomMemberPresence {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  isReady: boolean;
  onlineAt: string;
}

export interface RoomProfile {
  displayName: string;
  avatarUrl: string | null;
}

export function useRoomRealtime(
  roomId: string,
  currentUser: { id: string; displayName: string; avatarUrl: string | null } | null,
) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [reactions, setReactions] = useState<RoomReactionEvent[]>([]);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [presence, setPresence] = useState<RoomMemberPresence[]>([]);
  const [profiles, setProfiles] = useState<Record<string, RoomProfile>>({});
  const channelRef = useRef<ReturnType<ReturnType<typeof getSupabaseBrowserClient>["channel"]> | null>(null);
  const knownUserIds = useRef<Set<string>>(new Set());

  const loadProfiles = async (userIds: string[]) => {
    const missing = userIds.filter((id) => !knownUserIds.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => knownUserIds.current.add(id));

    const supabase = getSupabaseBrowserClient();
    const { data } = await supabase
      .from("profiles")
      .select("id, display_name, avatar_url")
      .in("id", missing);

    if (!data) return;
    setProfiles((prev) => {
      const next = { ...prev };
      for (const p of data) {
        next[p.id] = { displayName: p.display_name ?? "Penonton", avatarUrl: p.avatar_url };
      }
      return next;
    });
  };

  useEffect(() => {
    if (!roomId || !currentUser) return;
    const supabase = getSupabaseBrowserClient();

    supabase
      .from("room_messages")
      .select("*")
      .eq("room_id", roomId)
      .eq("is_deleted", false)
      .order("created_at", { ascending: true })
      .limit(100)
      .then(({ data }) => {
        if (data) {
          setMessages(data as RoomMessage[]);
          loadProfiles([...new Set((data as RoomMessage[]).map((m) => m.user_id))]);
        }
      });

    supabase
      .from("room_members")
      .select("user_id, role, profiles(display_name, avatar_url)")
      .eq("room_id", roomId)
      .is("left_at", null)
      .then(({ data }) => {
        if (!data) return;
        setProfiles((prev) => {
          const next = { ...prev };
          for (const row of data as unknown as {
            user_id: string;
            profiles: { display_name: string | null; avatar_url: string | null } | null;
          }[]) {
            knownUserIds.current.add(row.user_id);
            next[row.user_id] = {
              displayName: row.profiles?.display_name ?? "Penonton",
              avatarUrl: row.profiles?.avatar_url ?? null,
            };
          }
          return next;
        });
      });

    supabase
      .from("rooms")
      .select("id, is_playing, playback_seconds, last_action, last_synced_at, episode_id, episode_title")
      .eq("id", roomId)
      .single()
      .then(({ data }) => {
        if (data) setRoomState(data as RoomState);
      });

    const channel = supabase.channel(`room:${roomId}`, {
      config: { presence: { key: currentUser.id } },
    });
    channelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          const msg = payload.new as RoomMessage;
          setMessages((prev) => [...prev, msg]);
          loadProfiles([msg.user_id]);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        (payload) => {
          setRoomState(payload.new as RoomState);
        },
      )
      .on("broadcast", { event: "reaction" }, (payload) => {
        const reaction = payload.payload as RoomReactionEvent;
        setReactions((prev) => [...prev.slice(-20), reaction]);
        // Auto-expire each reaction after a few seconds so the floating
        // animation list doesn't grow forever.
        setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
        }, 4000);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{
          displayName: string;
          avatarUrl: string | null;
          isReady: boolean;
          online_at: string;
        }>();
        const list: RoomMemberPresence[] = Object.entries(state).map(([userId, entries]) => {
          const entry = entries[0];
          return {
            userId,
            displayName: entry?.displayName ?? "Penonton",
            avatarUrl: entry?.avatarUrl ?? null,
            isReady: entry?.isReady ?? false,
            onlineAt: entry?.online_at ?? "",
          };
        });
        setPresence(list);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl,
            isReady: false,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [roomId, currentUser?.id]);

  const [isReady, setIsReady] = useState(false);

  const broadcastReaction = (emoji: string) => {
    if (!channelRef.current || !currentUser) return;
    channelRef.current.send({
      type: "broadcast",
      event: "reaction",
      payload: {
        id: crypto.randomUUID(),
        user_id: currentUser.id,
        emoji,
        authorName: currentUser.displayName,
        createdAtMs: Date.now(),
      },
    });
  };

  const setReady = (ready: boolean) => {
    if (!channelRef.current || !currentUser) return;
    setIsReady(ready);
    channelRef.current.track({
      displayName: currentUser.displayName,
      avatarUrl: currentUser.avatarUrl,
      isReady: ready,
      online_at: new Date().toISOString(),
    });
  };

  return { messages, reactions, roomState, presence, profiles, broadcastReaction, setReady, isReady };
}
