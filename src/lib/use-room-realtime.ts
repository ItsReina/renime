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
  authorName?: string;
  authorAvatar?: string | null;
}

export interface RoomReactionEvent {
  id: string;
  user_id: string;
  emoji: string;
  authorName?: string;
}

export interface RoomState {
  id: string;
  is_playing: boolean;
  playback_seconds: number;
  last_action: string;
  last_synced_at: string;
}

export interface RoomMemberPresence {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  isReady: boolean;
  onlineAt: string;
}

export function useRoomRealtime(roomId: string, currentUser: { id: string; displayName: string; avatarUrl: string | null } | null) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [reactions, setReactions] = useState<RoomReactionEvent[]>([]);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [presence, setPresence] = useState<RoomMemberPresence[]>([]);
  const channelRef = useRef<ReturnType<ReturnType<typeof getSupabaseBrowserClient>["channel"]> | null>(null);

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
        if (data) setMessages(data as RoomMessage[]);
      });

    supabase
      .from("rooms")
      .select("id, is_playing, playback_seconds, last_action, last_synced_at")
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
          setMessages((prev) => [...prev, payload.new as RoomMessage]);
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
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ displayName: string; avatarUrl: string | null; isReady: boolean; online_at: string }>();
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

  const broadcastReaction = (emoji: string) => {
    if (!channelRef.current || !currentUser) return;
    channelRef.current.send({
      type: "broadcast",
      event: "reaction",
      payload: { id: crypto.randomUUID(), user_id: currentUser.id, emoji, authorName: currentUser.displayName },
    });
  };

  const setReady = (isReady: boolean) => {
    if (!channelRef.current || !currentUser) return;
    channelRef.current.track({
      displayName: currentUser.displayName,
      avatarUrl: currentUser.avatarUrl,
      isReady,
      online_at: new Date().toISOString(),
    });
  };

  return { messages, reactions, roomState, presence, broadcastReaction, setReady };
}
