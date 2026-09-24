import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/anime/ThemeToggle";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { signOut } from "@/lib/auth";
import {
  fetchProfileStats,
  removeWatchlistItem,
  removeSubscriptionItem,
  updateProfile,
  type DbWatchlistItem,
  type DbHistoryItem,
  type DbSubscriptionItem,
} from "@/lib/profile-data";
import { getPermission, requestNotificationPermission, showLocalNotification } from "@/lib/push";
import {
  Bookmark,
  ChevronRight,
  Play,
  Trash2,
  ArrowRight,
  Bell,
  Pencil,
  Check,
  X,
  LogOut,
  History,
  Users,
  Clock,
  Loader2,
} from "lucide-react";

export const Route = createFileRoute("/profil")({
  head: () => ({
    meta: [
      { title: "Profil — Renime" },
      { name: "description", content: "Kelola profil, watchlist, riwayat, dan notifikasi Renime." },
      { property: "og:title", content: "Profil — Renime" },
      { property: "og:description", content: "Kelola profil dan preferensi Renime." },
    ],
  }),
  component: ProfilPage,
});

interface SessionProfile {
  id: string;
  email: string | null;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
}

function ProfileHeader({
  profile,
  onUpdated,
}: {
  profile: SessionProfile;
  onUpdated: (name: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!nameInput.trim()) return;
    setIsSaving(true);
    try {
      await updateProfile(profile.id, { display_name: nameInput.trim() });
      onUpdated(nameInput.trim());
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs">
      <div className="h-24 bg-gradient-to-r from-primary/30 via-primary/10 to-transparent sm:h-28" />
      <div className="px-5 pb-5 sm:px-6">
        <div className="flex items-end gap-4 -mt-10 sm:-mt-12">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-card bg-secondary shadow-lg sm:h-24 sm:w-24">
            {profile.avatarUrl ? (
              <img src={profile.avatarUrl} alt={profile.displayName} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-muted-foreground">
                {profile.displayName.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 space-y-1">
          {isEditing ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={50}
                autoFocus
                className="h-9 w-full max-w-xs rounded-lg border border-border/80 bg-secondary/40 px-3 text-sm font-bold text-foreground focus:border-primary/60 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNameInput(profile.displayName);
                  setIsEditing(false);
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-secondary/40 text-foreground transition-all hover:bg-secondary cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-black text-foreground sm:text-xl">
                {profile.displayName}
              </h1>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="text-muted-foreground hover:text-primary cursor-pointer"
                aria-label="Ubah nama"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {profile.email ? <p className="text-xs text-muted-foreground">{profile.email}</p> : null}
        </div>
      </div>
    </div>
  );
}

function StatsRow({ episodes, watchlist, subs }: { episodes: number; watchlist: number; subs: number }) {
  const items = [
    { label: "Episode Ditonton", value: episodes, icon: History },
    { label: "Watchlist", value: watchlist, icon: Bookmark },
    { label: "Subscribe", value: subs, icon: Bell },
  ];

  return (
    <div className="grid grid-cols-3 divide-x divide-border rounded-2xl border border-border/80 bg-card">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="flex flex-col items-center gap-1 px-2 py-4 text-center">
            <Icon className="h-4 w-4 text-primary" />
            <span className="font-display text-lg font-bold text-foreground sm:text-xl">{item.value}</span>
            <span className="text-[10px] text-muted-foreground sm:text-[11px]">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function NotificationCard({ subscriptions, onUnsubscribe }: { subscriptions: DbSubscriptionItem[]; onUnsubscribe: (animeId: string) => void }) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPermission(getPermission());
  }, []);

  async function handleEnable() {
    setBusy(true);
    try {
      const result = await requestNotificationPermission();
      setPermission(result);
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    await showLocalNotification("Notifikasi uji coba", {
      body: "Kalau ini muncul di bar notifikasi HP kamu, berarti sudah aktif dan berfungsi.",
    });
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Bell className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-card-foreground">Notifikasi</p>
            <p className="text-xs text-muted-foreground">
              {permission === "unsupported"
                ? "Browser ini tidak mendukung notifikasi web."
                : permission === "granted"
                  ? "Notifikasi aktif di perangkat ini."
                  : permission === "denied"
                    ? "Notifikasi diblokir. Aktifkan lewat pengaturan browser."
                    : "Belum diaktifkan."}
            </p>
          </div>
        </div>
        {permission === "granted" ? (
          <button
            onClick={handleTest}
            className="press-soft shrink-0 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent cursor-pointer"
          >
            Tes
          </button>
        ) : permission === "default" ? (
          <button
            onClick={handleEnable}
            disabled={busy}
            className="press-soft shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            Aktifkan
          </button>
        ) : null}
      </div>

      {subscriptions.length > 0 ? (
        <div className="space-y-2 border-t border-border/60 pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            Anime yang di-subscribe ({subscriptions.length})
          </p>
          <ul className="space-y-1.5">
            {subscriptions.map((item) => (
              <li key={item.anime_id} className="flex items-center justify-between gap-2">
                <Link
                  to="/anime/$animeId"
                  params={{ animeId: item.anime_id }}
                  className="line-clamp-1 text-sm text-card-foreground hover:text-primary"
                >
                  {item.anime_title}
                </Link>
                <button
                  onClick={() => onUnsubscribe(item.anime_id)}
                  aria-label="Berhenti subscribe"
                  className="shrink-0 text-muted-foreground hover:text-red-500 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ProfileWatchlistSection({ watchlist, onRemove }: { watchlist: DbWatchlistItem[]; onRemove: (animeId: string) => void }) {
  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Bookmark className="h-4 w-4" />
          </span>
          <h3 className="font-display text-sm font-bold text-card-foreground">
            Watchlist Tersimpan ({watchlist.length})
          </h3>
        </div>
        {watchlist.length > 0 ? (
          <Link
            to="/watchlist"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Lihat Semua
            <ArrowRight className="h-3 w-3" />
          </Link>
        ) : null}
      </div>

      {watchlist.length === 0 ? (
        <div className="py-6 text-center">
          <p className="text-xs text-muted-foreground">
            Belum ada anime yang disimpan di watchlist.
          </p>
          <Link
            to="/"
            className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/20"
          >
            Cari Anime Favorit
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {watchlist.slice(0, 6).map((item) => (
            <div
              key={item.anime_id}
              className="group relative overflow-hidden rounded-xl border border-border/80 bg-background/50 transition-all hover:border-primary/50"
            >
              <Link to="/anime/$animeId" params={{ animeId: item.anime_id }} className="block">
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted">
                  {item.poster ? (
                    <img
                      src={item.poster}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    </div>
                  </div>
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs capitalize">
                    {item.status === "watching" ? "Menonton" : item.status === "completed" ? "Selesai" : "Rencana"}
                  </span>
                </div>
                <div className="p-2">
                  <p className="line-clamp-1 text-[11px] font-semibold text-card-foreground group-hover:text-primary transition-colors">
                    {item.title}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => onRemove(item.anime_id)}
                title="Hapus dari watchlist"
                aria-label={`Hapus ${item.title} dari watchlist`}
                className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-black/60 text-white/80 opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RecentHistorySection({ history }: { history: DbHistoryItem[] }) {
  if (history.length === 0) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Clock className="h-4 w-4" />
          </span>
          <h3 className="font-display text-sm font-bold text-card-foreground">Baru Ditonton</h3>
        </div>
        <Link
          to="/riwayat"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Lihat Semua
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="edge-fade no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
        {history.slice(0, 8).map((item) => (
          <Link
            key={item.episode_id}
            to="/watch/$episodeId"
            params={{ episodeId: item.episode_id }}
            search={{ a: item.anime_id }}
            className="group w-20 shrink-0 space-y-1.5 sm:w-24"
          >
            <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border/80 bg-muted">
              {item.poster ? (
                <img src={item.poster} alt={item.anime_title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
              ) : null}
            </div>
            <p className="line-clamp-1 text-[10px] font-semibold text-card-foreground group-hover:text-primary transition-colors">
              {item.anime_title}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ProfilPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [watchlist, setWatchlist] = useState<DbWatchlistItem[]>([]);
  const [history, setHistory] = useState<DbHistoryItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<DbSubscriptionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        navigate({ to: "/" });
        return;
      }

      const { data: dbProfile } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url")
        .eq("id", data.user.id)
        .single();

      setProfile({
        id: data.user.id,
        email: data.user.email ?? null,
        displayName: dbProfile?.display_name ?? data.user.email ?? "Pengguna",
        username: dbProfile?.username ?? null,
        avatarUrl: dbProfile?.avatar_url ?? null,
      });

      const stats = await fetchProfileStats(data.user.id);
      setWatchlist(stats.watchlist);
      setHistory(stats.history);
      setSubscriptions(stats.subscriptions);
      setIsLoading(false);
    });
  }, [navigate]);

  const handleRemoveWatchlist = async (animeId: string) => {
    if (!profile) return;
    setWatchlist((prev) => prev.filter((w) => w.anime_id !== animeId));
    await removeWatchlistItem(profile.id, animeId);
  };

  const handleUnsubscribe = async (animeId: string) => {
    if (!profile) return;
    setSubscriptions((prev) => prev.filter((s) => s.anime_id !== animeId));
    await removeSubscriptionItem(profile.id, animeId);
  };

  if (isLoading || !profile) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:space-y-6 sm:py-8">
      <ProfileHeader
        profile={profile}
        onUpdated={(name) => setProfile((p) => (p ? { ...p, displayName: name } : p))}
      />

      <StatsRow episodes={history.length} watchlist={watchlist.length} subs={subscriptions.length} />

      <RecentHistorySection history={history} />

      <ProfileWatchlistSection watchlist={watchlist} onRemove={handleRemoveWatchlist} />

      <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
        <div>
          <p className="text-sm font-medium text-card-foreground">Tema Tampilan</p>
          <p className="text-xs text-muted-foreground">Ganti antara mode terang dan gelap.</p>
        </div>
        <ThemeToggle />
      </div>

      <NotificationCard subscriptions={subscriptions} onUnsubscribe={handleUnsubscribe} />

      <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card">
        <Link
          to="/watchlist"
          className="flex items-center justify-between px-4 py-3.5 text-sm font-medium text-card-foreground hover:bg-secondary/40 transition-colors sm:px-5"
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="h-4 w-4 text-primary" />
            Watchlist Lengkap
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
        <Link
          to="/riwayat"
          className="flex items-center justify-between px-4 py-3.5 text-sm font-medium text-card-foreground hover:bg-secondary/40 transition-colors sm:px-5"
        >
          <span className="flex items-center gap-2.5">
            <History className="h-4 w-4 text-primary" />
            Riwayat Tontonan
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
        <Link
          to="/nobar"
          className="flex items-center justify-between px-4 py-3.5 text-sm font-medium text-card-foreground hover:bg-secondary/40 transition-colors sm:px-5"
        >
          <span className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-primary" />
            Nobar Bareng
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      </div>

      <button
        type="button"
        onClick={signOut}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/5 p-3.5 text-sm font-bold text-red-500 transition-colors hover:bg-red-500/10 cursor-pointer"
      >
        <LogOut className="h-4 w-4" />
        <span>Keluar dari Akun</span>
      </button>
    </div>
  );
}
