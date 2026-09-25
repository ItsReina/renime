import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { getPublicRooms, joinRoom, createRoom } from "@/lib/rooms.functions";
import { searchQuery, animeDetailQuery } from "@/lib/queries";
import {
  Users,
  Plus,
  LogIn,
  Radio,
  Lock,
  Globe,
  Search,
  Loader2,
  Play,
  X,
  ChevronRight,
} from "lucide-react";

export const Route = createFileRoute("/nobar/")({
  loader: async () => {
    const rooms = await getPublicRooms();
    return { rooms };
  },
  component: NobarIndexPage,
});

function NobarIndexPage() {
  const { rooms } = Route.useLoaderData();
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<{ id: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedTerm, setDebouncedTerm] = useState("");
  const [pickedAnimeId, setPickedAnimeId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setSession({ id: data.user.id });
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedTerm(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const { data: searchResults, isFetching: isSearching } = useQuery({
    ...searchQuery(debouncedTerm),
    enabled: debouncedTerm.length > 1,
  });

  const { data: pickedAnime, isFetching: isLoadingDetail } = useQuery({
    ...animeDetailQuery(pickedAnimeId ?? ""),
    enabled: Boolean(pickedAnimeId),
  });

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError(null);
    setIsJoining(true);
    try {
      const room = await joinRoom({ data: { code: joinCode.trim() } });
      navigate({ to: "/nobar/$roomCode", params: { roomCode: room.code } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal bergabung ke room");
    } finally {
      setIsJoining(false);
    }
  };

  const handleCreateFromEpisode = async (episode: { id: string; title: string; number: number }) => {
    if (!pickedAnime) return;
    setIsCreating(true);
    setError(null);
    try {
      const room = await createRoom({
        data: {
          episodeId: episode.id,
          animeId: pickedAnime.id,
          animeTitle: pickedAnime.title,
          episodeTitle: `Episode ${episode.number}`,
          poster: pickedAnime.poster,
          name: `Nobar ${pickedAnime.title}`,
          visibility: "private",
        },
      });
      navigate({ to: "/nobar/$roomCode", params: { roomCode: room.code } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat room nobar");
      setIsCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:py-8">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2.5 font-display text-2xl font-black text-foreground">
          <Users className="h-6 w-6 text-primary" />
          <span>Nobar Bareng</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Cari anime, pilih episode, room langsung terbuat. Lengkap dengan chat dan reaksi langsung.
        </p>
      </div>

      {!session ? (
        <div className="rounded-2xl border border-border/80 bg-card/60 p-6 text-center">
          <p className="text-sm text-muted-foreground">Masuk terlebih dahulu untuk membuat atau bergabung ke room nobar.</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="rounded-2xl border border-border/80 bg-card/60 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Plus className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-sm font-bold text-foreground">Buat Room Baru</h2>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPickedAnimeId(null);
                }}
                placeholder="Cari judul anime..."
                className="h-10 w-full rounded-lg border border-border/80 bg-secondary/40 pl-9 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setPickedAnimeId(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {!pickedAnimeId && debouncedTerm ? (
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {isSearching ? (
                  <div className="flex items-center justify-center py-6">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  </div>
                ) : searchResults?.items && searchResults.items.length > 0 ? (
                  searchResults.items.slice(0, 8).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPickedAnimeId(item.id)}
                      className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-secondary/70 cursor-pointer"
                    >
                      <img
                        src={item.poster ?? ""}
                        alt={item.title}
                        className="h-11 w-8 shrink-0 rounded-sm bg-muted object-cover"
                        loading="lazy"
                      />
                      <span className="line-clamp-1 flex-1 text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Tidak ada anime yang cocok.
                  </p>
                )}
              </div>
            ) : null}

            {pickedAnimeId ? (
              <div className="space-y-2.5 rounded-xl border border-border/60 bg-secondary/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="line-clamp-1 text-xs font-bold text-foreground">
                    {pickedAnime?.title ?? "Memuat..."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPickedAnimeId(null)}
                    className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isLoadingDetail ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  </div>
                ) : pickedAnime?.episodes && pickedAnime.episodes.length > 0 ? (
                  <div className="grid max-h-40 grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5 overflow-y-auto">
                    {[...pickedAnime.episodes]
                      .sort((a, b) => a.number - b.number)
                      .map((ep) => (
                        <button
                          key={ep.id}
                          type="button"
                          disabled={isCreating}
                          onClick={() => handleCreateFromEpisode(ep)}
                          className="flex aspect-square items-center justify-center rounded-lg border border-border/80 bg-background/70 text-xs font-bold text-foreground transition-all hover:scale-105 hover:border-primary/50 hover:bg-accent disabled:opacity-50 cursor-pointer"
                        >
                          {ep.number}
                        </button>
                      ))}
                  </div>
                ) : (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    Belum ada episode tersedia.
                  </p>
                )}
                {isCreating ? (
                  <p className="flex items-center justify-center gap-1.5 text-xs text-primary">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Membuat room...</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            {error ? <p className="text-xs text-red-500">{error}</p> : null}
          </div>

          <form onSubmit={handleJoin} className="rounded-2xl border border-border/80 bg-card/60 p-5 space-y-3 self-start">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <LogIn className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-sm font-bold text-foreground">Gabung dengan Kode</h2>
            </div>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[IO]/g, ""))}
              placeholder="Masukkan kode room"
              maxLength={6}
              className="h-10 w-full rounded-lg border border-border/80 bg-secondary/40 px-3 text-sm font-mono tracking-widest text-foreground placeholder:font-sans placeholder:tracking-normal placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={isJoining}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
            >
              <span>{isJoining ? "Bergabung..." : "Gabung Room"}</span>
            </button>
          </form>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-foreground">
          <Radio className="h-4.5 w-4.5 text-primary" />
          <span>Room Publik Aktif</span>
        </h2>

        {rooms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/80 p-8 text-center text-sm text-muted-foreground">
            Belum ada room publik yang aktif saat ini.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <Link
                key={room.id}
                to="/nobar/$roomCode"
                params={{ roomCode: room.code }}
                className="group flex gap-3 rounded-xl border border-border/80 bg-card p-3 transition-all hover:border-primary/50"
              >
                <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {room.poster ? (
                    <img src={room.poster} alt={room.anime_title} className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    {room.visibility === "public" ? (
                      <Globe className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Lock className="h-3 w-3 text-muted-foreground" />
                    )}
                    <p className="line-clamp-1 text-xs font-bold text-foreground">{room.name}</p>
                  </div>
                  <p className="line-clamp-1 text-[11px] text-muted-foreground">{room.anime_title}</p>
                  <p className="text-[10px] font-mono text-primary">{room.code}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
