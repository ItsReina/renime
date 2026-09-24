import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { createRoom } from "@/lib/rooms.functions";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { Users, Loader2 } from "lucide-react";
import type { EpisodeSummary } from "@/lib/anime-types";

export function CreateRoomButton({
  animeId,
  animeTitle,
  poster,
  targetEpisode,
}: {
  animeId: string;
  animeTitle: string;
  poster: string | null;
  targetEpisode: EpisodeSummary | null;
}) {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateRoom = async () => {
    if (!targetEpisode) return;
    setError(null);
    setIsCreating(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        navigate({ to: "/nobar" });
        return;
      }

      const room = await createRoom({
        data: {
          episodeId: targetEpisode.id,
          animeId,
          animeTitle,
          episodeTitle: targetEpisode.title,
          poster,
          name: `Nobar ${animeTitle}`,
          visibility: "private",
        },
      });

      navigate({ to: "/nobar/$roomCode", params: { roomCode: room.code } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat room nobar");
      setIsCreating(false);
    }
  };

  if (!targetEpisode) return null;

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handleCreateRoom}
        disabled={isCreating}
        className="press-soft inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-5 py-3 text-sm font-bold text-primary transition hover:bg-primary/20 disabled:opacity-60 cursor-pointer"
      >
        {isCreating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />}
        <span>{isCreating ? "Membuat Room..." : "Nobar Bareng"}</span>
      </button>
      {error ? <p className="text-[11px] text-red-500 px-1">{error}</p> : null}
    </div>
  );
}
