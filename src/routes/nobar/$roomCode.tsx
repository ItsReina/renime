import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { joinRoom, updateRoomPlayback, sendRoomMessage, kickRoomMember, endRoom } from "@/lib/rooms.functions";
import { useRoomRealtime } from "@/lib/use-room-realtime";
import { VideoPlayer } from "@/components/anime/VideoPlayer";
import {
  Users,
  Send,
  Play,
  Pause,
  Copy,
  Check,
  Crown,
  LogOut,
  UserX,
  ThumbsUp,
  Heart,
  Laugh,
  Flame,
  PartyPopper,
} from "lucide-react";

const REACTION_EMOJI = [
  { icon: ThumbsUp, key: "thumbs_up" },
  { icon: Heart, key: "heart" },
  { icon: Laugh, key: "laugh" },
  { icon: Flame, key: "fire" },
  { icon: PartyPopper, key: "party" },
];

export const Route = createFileRoute("/nobar/$roomCode")({
  component: RoomPage,
});

interface CurrentUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

function RoomPage() {
  const { roomCode } = Route.useParams();
  const navigate = useNavigate();
  const [room, setRoom] = useState<Awaited<ReturnType<typeof joinRoom>> | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        navigate({ to: "/nobar" });
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", data.user.id)
        .single();

      setCurrentUser({
        id: data.user.id,
        displayName: profile?.display_name ?? data.user.email ?? "Penonton",
        avatarUrl: profile?.avatar_url ?? null,
      });

      try {
        const joined = await joinRoom({ data: { code: roomCode } });
        setRoom(joined);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Gagal membuka room");
      }
    });
  }, [roomCode, navigate]);

  const { messages, reactions, roomState, presence, broadcastReaction, setReady } = useRoomRealtime(
    room?.id ?? "",
    currentUser,
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const isHost = room && currentUser && room.host_id === currentUser.id;
  const isPlaying = roomState?.is_playing ?? false;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !room) return;
    const content = messageInput;
    setMessageInput("");
    await sendRoomMessage({ data: { roomId: room.id, content } });
  };

  const handleToggleSignal = async () => {
    if (!room) return;
    await updateRoomPlayback({
      data: {
        roomId: room.id,
        isPlaying: !isPlaying,
        lastAction: !isPlaying ? "play" : "pause",
      },
    });
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKick = async (userId: string) => {
    if (!room) return;
    await kickRoomMember({ data: { roomId: room.id, userId } });
  };

  const handleEndRoom = async () => {
    if (!room) return;
    await endRoom({ data: { roomId: room.id } });
    navigate({ to: "/nobar" });
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground">{loadError}</p>
      </div>
    );
  }

  if (!room || !currentUser) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground">Memuat room...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h1 className="font-display text-lg font-bold text-foreground">{room.name}</h1>
              <p className="text-xs text-muted-foreground">
                {room.anime_title}
                {room.episode_title ? ` · ${room.episode_title}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/80 bg-secondary/40 px-2.5 text-xs font-mono font-bold text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{roomCode}</span>
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={handleEndRoom}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-bold text-red-500 transition-colors hover:bg-red-500/20 cursor-pointer"
                >
                  <span>Akhiri Room</span>
                </button>
              ) : null}
            </div>
          </div>

          <VideoPlayer src={null} />

          <div className="rounded-2xl border border-border/80 bg-card/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${isPlaying ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`}
                />
                <span className="text-xs font-semibold text-foreground">
                  {isPlaying ? "Host memberi aba-aba: Mulai Sekarang" : "Menunggu aba-aba host"}
                </span>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={handleToggleSignal}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  <span>{isPlaying ? "Kirim Aba-aba Pause" : "Kirim Aba-aba Mulai"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setReady(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-secondary/60 px-3.5 text-xs font-bold text-foreground transition-all hover:bg-secondary cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Tandai Siap</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Nobar bersifat sinkronisasi manual: setiap anggota memutar video di server masing-masing lalu menekan
              Play saat host memberi aba-aba, karena beberapa server streaming tidak mendukung sinkronisasi otomatis.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {REACTION_EMOJI.map(({ icon: Icon, key }) => (
              <button
                key={key}
                type="button"
                onClick={() => broadcastReaction(key)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-secondary/40 text-foreground transition-all hover:bg-secondary hover:text-primary active:scale-90 cursor-pointer"
              >
                <Icon className="h-4.5 w-4.5" />
              </button>
            ))}
          </div>

          {reactions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {reactions.slice(-10).map((r) => {
                const found = REACTION_EMOJI.find((e) => e.key === r.emoji);
                const Icon = found?.icon ?? Heart;
                return (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded-full bg-secondary/60 px-2 py-1 text-[10px] text-muted-foreground animate-in fade-in"
                  >
                    <Icon className="h-3 w-3 text-primary" />
                    <span>{r.authorName}</span>
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-border/80 bg-card/60 p-4 space-y-2.5">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              <span>Anggota ({presence.length})</span>
            </h2>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {presence.map((p) => (
                <div key={p.userId} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full bg-muted">
                      {p.avatarUrl ? <img src={p.avatarUrl} alt={p.displayName} className="h-full w-full object-cover" /> : null}
                    </div>
                    <span className="truncate text-xs text-foreground">{p.displayName}</span>
                    {room.host_id === p.userId ? <Crown className="h-3 w-3 shrink-0 text-amber-500" /> : null}
                    {p.isReady ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" /> : null}
                  </div>
                  {isHost && p.userId !== currentUser.id ? (
                    <button
                      type="button"
                      onClick={() => handleKick(p.userId)}
                      className="text-muted-foreground hover:text-red-500 cursor-pointer"
                      aria-label="Keluarkan anggota"
                    >
                      <UserX className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-border/80 bg-card/60 h-96">
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              {messages.map((m) => (
                <div key={m.id} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold text-primary">
                      {m.user_id === currentUser.id ? "Kamu" : presence.find((p) => p.userId === m.user_id)?.displayName ?? "Penonton"}
                    </p>
                    <p className="break-words text-xs text-foreground">{m.content}</p>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-border/60 p-2.5">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Ketik pesan..."
                maxLength={500}
                className="h-9 flex-1 rounded-lg border border-border/80 bg-secondary/40 px-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
              />
              <button
                type="submit"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 cursor-pointer"
                aria-label="Kirim pesan"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
