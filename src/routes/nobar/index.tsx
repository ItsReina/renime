import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { getPublicRooms, joinRoom } from "@/lib/rooms.functions";
import { useQuery } from "@tanstack/react-query";
import { Users, Plus, LogIn, Radio, Lock, Globe } from "lucide-react";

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

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setSession({ id: data.user.id });
    });
  }, []);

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

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2.5 font-display text-2xl font-black text-foreground">
          <Users className="h-6 w-6 text-primary" />
          <span>Nobar Bareng</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Buat room atau gabung pakai kode, nonton anime bareng teman lengkap dengan chat dan reaksi langsung.
        </p>
      </div>

      {!session ? (
        <div className="rounded-2xl border border-border/80 bg-card/60 p-6 text-center">
          <p className="text-sm text-muted-foreground">Masuk terlebih dahulu untuk membuat atau bergabung ke room nobar.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-border/80 bg-card/60 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Plus className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-sm font-bold text-foreground">Buat Room Baru</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Mulai dari halaman episode yang ingin ditonton, lalu klik tombol Nobar.
            </p>
            <Link
              to="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground transition-all hover:bg-primary/90"
            >
              <span>Cari Anime</span>
            </Link>
          </div>

          <form onSubmit={handleJoin} className="rounded-2xl border border-border/80 bg-card/60 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <LogIn className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-sm font-bold text-foreground">Gabung dengan Kode</h2>
            </div>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Masukkan kode room"
              maxLength={6}
              className="h-10 w-full rounded-lg border border-border/80 bg-secondary/40 px-3 text-sm font-mono tracking-widest text-foreground placeholder:font-sans placeholder:tracking-normal placeholder:text-muted-foreground focus:border-primary/60 focus:outline-hidden"
            />
            {error ? <p className="text-xs text-red-500">{error}</p> : null}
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
