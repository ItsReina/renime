import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import {
  joinRoom,
  updateRoomPlayback,
  sendRoomMessage,
  kickRoomMember,
  endRoom,
  changeRoomEpisode,
} from "@/lib/rooms.functions";
import { fetchResolveServer } from "@/lib/anime.functions";
import { streamQuery, animeDetailQuery } from "@/lib/queries";
import { useRoomRealtime } from "@/lib/use-room-realtime";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/anime/VideoPlayer";
import { ServerList } from "@/components/anime/ServerList";
import { cn } from "@/lib/utils";
import {
  Users,
  Send,
  Play,
  Pause,
  Copy,
  Check,
  Crown,
  UserX,
  ThumbsUp,
  Heart,
  Laugh,
  Flame,
  PartyPopper,
  MessageCircle,
  Settings2,
  ChevronLeft,
  ChevronRight,
  X,
  Radio,
  ListVideo,
  Expand,
  Shrink,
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
  const [mobilePanel, setMobilePanel] = useState<"player" | "chat">("player");
  const [showServerPanel, setShowServerPanel] = useState(false);
  const [currentStreamUrl, setCurrentStreamUrl] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [showOverlayChat, setShowOverlayChat] = useState(false);
  const [overlayMessageInput, setOverlayMessageInput] = useState("");
  const [showEpisodePanel, setShowEpisodePanel] = useState(false);
  const [isCustomFullscreen, setIsCustomFullscreen] = useState(false);
  const playerRef = useRef<VideoPlayerHandle>(null);
  const lastAppliedActionRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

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

  const { messages, reactions, roomState, presence, profiles, broadcastReaction, setReady, isReady } =
    useRoomRealtime(room?.id ?? "", currentUser);

  const isHost = Boolean(room && currentUser && room.host_id === currentUser.id);
  const isPlaying = roomState?.is_playing ?? false;
  // The room's current episode, kept in sync for everyone via roomState
  // (realtime). Falls back to the episode the room was created with until
  // roomState has loaded.
  const activeEpisodeId = roomState?.episode_id ?? room?.episode_id ?? "";
  const activeEpisodeTitle = roomState?.episode_title ?? room?.episode_title ?? null;

  const stream = useQuery({
    ...streamQuery(activeEpisodeId),
    enabled: Boolean(activeEpisodeId),
  });

  const animeDetail = useQuery({
    ...animeDetailQuery(room?.anime_id ?? ""),
    enabled: Boolean(room?.anime_id) && showEpisodePanel,
  });

  // Clear the old stream URL immediately when the active episode changes,
  // so the player shows a loading state instead of silently continuing to
  // play the previous episode while the new one's stream is being fetched.
  useEffect(() => {
    setCurrentStreamUrl(null);
  }, [activeEpisodeId]);

  useEffect(() => {
    if (stream.data?.defaultStreamingUrl) {
      setCurrentStreamUrl(stream.data.defaultStreamingUrl);
    }
  }, [stream.data?.defaultStreamingUrl]);

  const qualityGroups = useMemo(() => stream.data?.servers?.qualities ?? [], [stream.data]);

  const handleServerSelect = async (serverId: string) => {
    if (isResolving) return;
    setIsResolving(true);
    try {
      const res = await fetchResolveServer({ data: { serverId } });
      if (res.url) setCurrentStreamUrl(res.url);
    } catch (err) {
      console.error("Gagal mengganti server:", err);
    } finally {
      setIsResolving(false);
    }
  };

  // Let Escape close our custom (CSS-based) fullscreen too, matching the
  // behavior people expect from native fullscreen.
  useEffect(() => {
    if (!isCustomFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCustomFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCustomFullscreen]);

  const [episodeChangeError, setEpisodeChangeError] = useState<string | null>(null);
  const [isChangingEpisode, setIsChangingEpisode] = useState(false);

  const handleSelectEpisode = async (episodeId: string, episodeTitle?: string) => {
    if (!room || !isHost || episodeId === activeEpisodeId || isChangingEpisode) return;
    setEpisodeChangeError(null);
    setIsChangingEpisode(true);
    try {
      await changeRoomEpisode({
        data: { roomId: room.id, episodeId, episodeTitle: episodeTitle ?? undefined },
      });
      // Only close the panel once the update actually succeeded -- closing
      // it beforehand hid failures and made it look like nothing happened.
      setShowEpisodePanel(false);
    } catch (err) {
      setEpisodeChangeError(err instanceof Error ? err.message : "Gagal mengganti episode");
    } finally {
      setIsChangingEpisode(false);
    }
  };

  // Apply host's play/pause/seek signal to a directly-controllable
  // player (video.js / mp4 / m3u8). Iframe-embedded sources can't be
  // driven from JS across origins, so for those this only updates the
  // on-screen indicator -- viewers still press play manually.
  useEffect(() => {
    if (!roomState || !playerRef.current?.canControl) return;
    const actionKey = `${roomState.last_action}:${roomState.last_synced_at}`;
    if (lastAppliedActionRef.current === actionKey) return;
    lastAppliedActionRef.current = actionKey;

    playerRef.current.seekTo(roomState.playback_seconds);
    if (roomState.is_playing) {
      playerRef.current.play();
    } else {
      playerRef.current.pause();
    }
  }, [roomState?.last_action, roomState?.last_synced_at, roomState?.playback_seconds, roomState?.is_playing]);

  // While the host's signal is "playing", periodically push the
  // current playback position so viewers who join late (and any
  // directly-controllable players) can catch up to the right second.
  useEffect(() => {
    if (!isHost || !room || !roomState?.is_playing) return;
    const interval = setInterval(() => {
      const seconds = playerRef.current?.getCurrentTime();
      if (seconds == null) return;
      updateRoomPlayback({
        data: { roomId: room.id, isPlaying: true, lastAction: "seek", playbackSeconds: seconds },
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [isHost, room, roomState?.is_playing]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !room) return;
    const content = messageInput;
    setMessageInput("");
    await sendRoomMessage({ data: { roomId: room.id, content } });
  };

  const handleSendOverlayMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overlayMessageInput.trim() || !room) return;
    const content = overlayMessageInput;
    setOverlayMessageInput("");
    await sendRoomMessage({ data: { roomId: room.id, content } });
  };

  const handleToggleSignal = async () => {
    if (!room) return;
    const nextIsPlaying = !isPlaying;
    // Send the actual current second of the host's player (when
    // controllable) so guests -- and late joiners -- can seek to the
    // right spot instead of always landing on 0.
    const seconds = playerRef.current?.getCurrentTime() ?? roomState?.playback_seconds ?? 0;
    await updateRoomPlayback({
      data: {
        roomId: room.id,
        isPlaying: nextIsPlaying,
        lastAction: nextIsPlaying ? "play" : "pause",
        playbackSeconds: seconds,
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
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-muted-foreground">{loadError}</p>
        <Link
          to="/nobar"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
        >
          Kembali ke Nobar
        </Link>
      </div>
    );
  }

  if (!room || !currentUser) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Memuat room...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] px-3 sm:px-4 py-4 sm:py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Radio className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate font-display text-base sm:text-lg font-bold text-foreground">
              {room.name}
            </h1>
          </div>
          <p className="truncate pl-9 text-xs text-muted-foreground">
            {room.anime_title}
            {activeEpisodeTitle ? ` · ${activeEpisodeTitle}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-secondary/40 px-3 text-xs font-mono font-bold text-foreground transition-colors hover:bg-secondary cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{roomCode}</span>
          </button>
          {isHost ? (
            <button
              type="button"
              onClick={handleEndRoom}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 text-xs font-bold text-red-500 transition-colors hover:bg-red-500/20 cursor-pointer"
            >
              <span>Akhiri</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="mb-4 flex gap-1.5 rounded-xl border border-border/80 bg-card/60 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePanel("player")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors",
            mobilePanel === "player" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          <Play className="h-3.5 w-3.5" />
          <span>Player</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel("chat")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors",
            mobilePanel === "chat" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>Chat ({messages.length})</span>
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className={cn("space-y-4", mobilePanel !== "player" && "hidden lg:block")}>
          {/* stageRef wraps the video + its overlay chat together. Custom
              fullscreen toggles CSS on this wrapper instead of calling
              requestFullscreen() on the video/iframe itself -- iframes
              (e.g. YouTube embeds) put ONLY themselves into native
              fullscreen, which strands our overlay chat outside of it and
              makes it disappear. Fullscreening this wrapper instead keeps
              the chat visible no matter what kind of video source it is. */}
          <div
            ref={stageRef}
            className={cn(
              isCustomFullscreen &&
                "fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-black/98 backdrop-blur-xl",
            )}
          >
            {/* Video stays a true 16:9 and is capped so it never eats the
                whole viewport height -- leaving room for the chat panel
                stacked below it, as requested (video on top, chat below
                when in fullscreen), instead of chat floating on top of it. */}
            <div
              className={cn(
                isCustomFullscreen && "w-full max-w-5xl shrink-0 px-2 pt-2 sm:px-6 sm:pt-6",
              )}
            >
              <div className={cn(isCustomFullscreen && "aspect-video max-h-[62vh] w-full overflow-hidden rounded-xl shadow-2xl")}>
          {stream.isPending || (!currentStreamUrl && !stream.error) ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border/80 bg-black text-sm text-muted-foreground">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span>Menyiapkan pemutar video...</span>
            </div>
          ) : stream.error ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-red-500/30 bg-card p-6 text-center">
              <p className="text-sm text-muted-foreground">Gagal memuat sumber video episode ini.</p>
              <button
                type="button"
                onClick={() => stream.refetch()}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          ) : (
            <VideoPlayer
              ref={playerRef}
              src={currentStreamUrl}
              overlay={
                <>
                  {/* Toggle button for the overlay chat, pinned to the
                      video's edge. Only shown OUTSIDE fullscreen -- in
                      fullscreen the chat toggle lives below the video
                      instead (see the stacked chat panel), so this button
                      is hidden there to avoid showing two chat toggles. */}
                  {!isCustomFullscreen ? (
                    <button
                      type="button"
                      onClick={() => setShowOverlayChat((v) => !v)}
                      className={cn(
                        "absolute top-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/50 text-white shadow-md backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/70 active:scale-95 cursor-pointer sm:top-3 sm:h-9 sm:w-9",
                        showOverlayChat ? "right-[13rem] sm:right-[15.5rem]" : "right-2.5 sm:right-3",
                      )}
                      aria-label={showOverlayChat ? "Tutup obrolan" : "Buka obrolan"}
                    >
                      {showOverlayChat ? (
                        <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      ) : (
                        <MessageCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      )}
                    </button>
                  ) : null}

                  {/* Custom fullscreen toggle -- expands the stageRef wrapper
                      (video + overlay chat) via CSS, NOT the browser's native
                      Fullscreen API. Native fullscreen on an iframe/video.js
                      element only shows that element's own subtree, which is
                      why the overlay chat used to vanish on fullscreen. */}
                  <button
                    type="button"
                    onClick={() => setIsCustomFullscreen((v) => !v)}
                    className="absolute top-2.5 left-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/50 text-white shadow-md backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/70 active:scale-95 cursor-pointer sm:top-3 sm:left-3 sm:h-9 sm:w-9"
                    aria-label={isCustomFullscreen ? "Keluar layar penuh" : "Layar penuh"}
                  >
                    {isCustomFullscreen ? (
                      <Shrink className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    ) : (
                      <Expand className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    )}
                  </button>

                  {/* Floating comment-bubble overlay: chat that sits beside
                      the video, closable. Only used outside fullscreen --
                      in fullscreen the chat is rendered stacked below the
                      video instead (see below), not floating on top of it. */}
                  {showOverlayChat && !isCustomFullscreen ? (
                    <div className="absolute inset-y-0 right-0 z-10 flex w-[13rem] flex-col overflow-hidden border-l border-white/10 bg-black/60 backdrop-blur-md sm:w-[15.5rem]">
                      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2.5 text-[11px] font-bold tracking-wide text-white/90">
                        <MessageCircle className="h-3 w-3 text-primary" />
                        <span>Obrolan Nobar</span>
                      </div>
                      <div className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2.5 [scrollbar-width:thin]">
                        {messages.slice(-40).map((m) => {
                          const author = profiles[m.user_id];
                          const isMine = m.user_id === currentUser.id;
                          const displayName = isMine ? "Kamu" : (author?.displayName ?? "Penonton");
                          const avatarUrl = isMine ? currentUser.avatarUrl : (author?.avatarUrl ?? null);
                          return (
                            <div
                              key={m.id}
                              className="flex items-start gap-1.5 rounded-xl bg-white/5 px-2 py-1.5 text-[11px] leading-snug text-white"
                            >
                              <div className="mt-0.5 h-4.5 w-4.5 shrink-0 overflow-hidden rounded-full bg-white/15 ring-1 ring-white/10">
                                {avatarUrl ? (
                                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[8px] font-bold">
                                    {displayName.charAt(0).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-primary">{displayName}: </span>
                                <span className="break-words text-white/90">{m.content}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <form
                        onSubmit={handleSendOverlayMessage}
                        className="flex items-center gap-1.5 border-t border-white/10 p-2"
                      >
                        <input
                          type="text"
                          value={overlayMessageInput}
                          onChange={(e) => setOverlayMessageInput(e.target.value)}
                          placeholder="Ketik pesan..."
                          maxLength={500}
                          className="h-8 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] text-white placeholder:text-white/40 focus:border-primary/60 focus:outline-hidden"
                        />
                        <button
                          type="submit"
                          disabled={!overlayMessageInput.trim()}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:opacity-40 cursor-pointer"
                          aria-label="Kirim pesan"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    </div>
                  ) : null}
                </>
              }
            />
          )}
              </div>
            </div>

            {/* Chat panel stacked below the video, full width -- shown only
                in fullscreen mode. Toggleable the same way as the floating
                overlay outside fullscreen. */}
            {isCustomFullscreen ? (
              <div className="flex w-full max-w-5xl flex-1 flex-col overflow-hidden px-2 pb-2 sm:px-6 sm:pb-6">
                <button
                  type="button"
                  onClick={() => setShowOverlayChat((v) => !v)}
                  className="mt-3 mb-2 inline-flex h-8 w-fit items-center gap-1.5 self-center rounded-full border border-white/10 bg-white/5 px-3.5 text-[11px] font-semibold text-white/80 backdrop-blur-md transition-all hover:bg-white/10 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-primary" />
                  <span>{showOverlayChat ? "Sembunyikan Obrolan" : "Tampilkan Obrolan"}</span>
                  <ChevronRight className={cn("h-3 w-3 transition-transform", showOverlayChat ? "-rotate-90" : "rotate-90")} />
                </button>

                {showOverlayChat ? (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5 backdrop-blur-md">
                    <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
                      {messages.slice(-60).map((m) => {
                        const author = profiles[m.user_id];
                        const isMine = m.user_id === currentUser.id;
                        const displayName = isMine ? "Kamu" : (author?.displayName ?? "Penonton");
                        const avatarUrl = isMine ? currentUser.avatarUrl : (author?.avatarUrl ?? null);
                        return (
                          <div
                            key={m.id}
                            className="flex items-start gap-2 rounded-xl bg-white/5 px-2.5 py-1.5 text-xs leading-snug text-white"
                          >
                            <div className="mt-0.5 h-5 w-5 shrink-0 overflow-hidden rounded-full bg-white/15 ring-1 ring-white/10">
                              {avatarUrl ? (
                                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[9px] font-bold">
                                  {displayName.charAt(0).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-primary">{displayName}: </span>
                              <span className="break-words text-white/90">{m.content}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <form
                      onSubmit={handleSendOverlayMessage}
                      className="flex items-center gap-2 border-t border-white/10 p-2.5"
                    >
                      <input
                        type="text"
                        value={overlayMessageInput}
                        onChange={(e) => setOverlayMessageInput(e.target.value)}
                        placeholder="Ketik pesan..."
                        maxLength={500}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 text-xs text-white placeholder:text-white/40 focus:border-primary/60 focus:outline-hidden"
                      />
                      <button
                        type="submit"
                        disabled={!overlayMessageInput.trim()}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:opacity-40 cursor-pointer"
                        aria-label="Kirim pesan"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </form>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowServerPanel((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-secondary/40 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5 text-primary" />
                <span>Pilih Server</span>
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={() => setShowEpisodePanel((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-secondary/40 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary cursor-pointer"
                >
                  <ListVideo className="h-3.5 w-3.5 text-primary" />
                  <span>Ganti Episode</span>
                </button>
              ) : null}
            </div>
            {isResolving ? (
              <span className="text-xs text-muted-foreground">Mengganti server...</span>
            ) : null}
          </div>

          {showEpisodePanel && isHost ? (
            <div className="rounded-2xl border border-border/80 bg-card/60 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pilih Episode (akan berganti untuk semua orang di room)
              </p>
              {episodeChangeError ? (
                <p className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-500">
                  {episodeChangeError}
                </p>
              ) : null}
              {isChangingEpisode ? (
                <p className="mb-2 text-[11px] text-muted-foreground">Mengganti episode...</p>
              ) : null}
              {animeDetail.isPending ? (
                <p className="text-xs text-muted-foreground">Memuat daftar episode...</p>
              ) : animeDetail.error ? (
                <p className="text-xs text-muted-foreground">Gagal memuat daftar episode.</p>
              ) : (animeDetail.data?.episodes?.length ?? 0) === 0 ? (
                <p className="text-xs text-muted-foreground">Belum ada episode tersedia.</p>
              ) : (
                <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-6">
                  {[...(animeDetail.data?.episodes ?? [])]
                    .sort((a, b) => a.number - b.number)
                    .map((ep) => {
                      const isActive = ep.id === activeEpisodeId;
                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => handleSelectEpisode(ep.id, ep.title)}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
                            isActive
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/80 bg-secondary/40 text-foreground hover:border-primary/50 hover:bg-secondary",
                          )}
                        >
                          Eps {ep.number}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          ) : null}

          {showServerPanel ? (
            <div className="rounded-2xl border border-border/80 bg-card/60 p-4">
              {qualityGroups.length > 0 ? (
                <div className="space-y-3">
                  {qualityGroups.map((group) => (
                    <div key={group.quality} className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {group.quality}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {group.serverList.map((s) => (
                          <button
                            key={s.serverId}
                            type="button"
                            onClick={() => handleServerSelect(s.serverId)}
                            className="rounded-lg border border-border/80 bg-secondary/40 px-2.5 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-secondary cursor-pointer"
                          >
                            {s.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Server belum tersedia untuk episode ini.</p>
              )}
            </div>
          ) : null}

          <div className="rounded-2xl border border-border/80 bg-card/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    isPlaying ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground",
                  )}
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
                  onClick={() => setReady(!isReady)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-bold transition-all active:scale-95 cursor-pointer",
                    isReady
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25"
                      : "border-border/80 bg-secondary/60 text-foreground hover:bg-secondary",
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{isReady ? "Siap!" : "Tandai Siap"}</span>
                </button>
              )}
            </div>
            {isHost ? (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {presence.filter((p) => p.isReady).length} / {presence.length} anggota sudah menandai siap.
                {playerRef.current?.canControl
                  ? " Video akan otomatis play/pause/seek untuk sumber langsung."
                  : " Nobar sinkronisasi manual untuk sumber ini: minta semua tekan Play saat kamu kirim aba-aba."}
              </p>
            ) : (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {playerRef.current?.canControl
                  ? "Video akan otomatis ikut aba-aba host."
                  : "Nobar bersifat sinkronisasi manual: putar video lalu tekan Play saat host memberi aba-aba."}
              </p>
            )}
          </div>

          <div className="relative">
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

            {/* Floating reaction burst -- each reaction animates up and fades out, then auto-removes itself */}
            <div className="pointer-events-none absolute inset-x-0 bottom-full flex h-24 items-end justify-center gap-2 overflow-visible">
              {reactions.map((r) => {
                const found = REACTION_EMOJI.find((e) => e.key === r.emoji);
                const Icon = found?.icon ?? Heart;
                return (
                  <div
                    key={r.id}
                    className="flex flex-col items-center gap-1 animate-[float-up_4s_ease-out_forwards]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-medium text-foreground shadow">
                      {r.authorName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <style>{`
            @keyframes float-up {
              0% { transform: translateY(0) scale(0.6); opacity: 0; }
              15% { transform: translateY(-10px) scale(1); opacity: 1; }
              80% { transform: translateY(-70px) scale(1); opacity: 1; }
              100% { transform: translateY(-95px) scale(0.9); opacity: 0; }
            }
          `}</style>
        </div>

        <div className={cn("space-y-4", mobilePanel !== "chat" && "hidden lg:block")}>
          <div className="rounded-2xl border border-border/80 bg-card/60 p-4 space-y-2.5">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              <span>Anggota ({presence.length})</span>
            </h2>
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {presence.map((p) => (
                <div key={p.userId} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full bg-muted">
                      {p.avatarUrl ? (
                        <img src={p.avatarUrl} alt={p.displayName} className="h-full w-full object-cover" />
                      ) : null}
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

          <div className="flex h-[420px] flex-col rounded-2xl border border-border/80 bg-card/60 lg:h-[560px]">
            <div className="flex items-center gap-2 border-b border-border/60 p-3.5">
              <MessageCircle className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-bold text-foreground">Obrolan Nobar</span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Belum ada obrolan. Sapa teman nobarmu!
                </p>
              ) : (
messages.map((m) => {
                  const author = profiles[m.user_id];
                  const isMine = m.user_id === currentUser.id;
                  const displayAvatar = isMine ? currentUser.avatarUrl : author?.avatarUrl;
                  const displayName = isMine ? "Kamu" : (author?.displayName ?? "Penonton");
                  return (
                    <div key={m.id} className={cn("flex items-start gap-2.5", isMine && "flex-row-reverse")}>
                      <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted">
                        {displayAvatar ? (
                          <img src={displayAvatar} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[9px] font-bold text-muted-foreground">
                            {displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className={cn("min-w-0 max-w-[75%] space-y-0.5", isMine && "items-end text-right")}>
                        <p className="text-[10px] font-semibold text-muted-foreground">
                          {displayName}
                        </p>
                        <div
                          className={cn(
                            "inline-block break-words rounded-2xl px-3 py-1.5 text-xs",
                            isMine
                              ? "rounded-tr-sm bg-primary text-primary-foreground"
                              : "rounded-tl-sm bg-secondary text-foreground",
                          )}
                        >
                          {m.content}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-border/60 p-2.5">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Ketik pesan..."
                maxLength={500}
                className="h-10 flex-1 rounded-xl border border-border/80 bg-secondary/40 px-3.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={!messageInput.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:opacity-40 cursor-pointer"
                aria-label="Kirim pesan"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
