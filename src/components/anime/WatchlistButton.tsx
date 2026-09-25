import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import { isInWatchlistDb, toggleWatchlistDb } from "@/lib/profile-data";
import { cn } from "@/lib/utils";
import { Bookmark, Check } from "lucide-react";
import { toast } from "sonner";

export function WatchlistButton({
  animeId,
  title,
  poster,
  variant = "solid",
  size = "md",
  showToast = true,
  className,
}: {
  animeId: string;
  title: string;
  poster: string | null;
  variant?: "solid" | "glass" | "card-overlay" | "outline";
  size?: "sm" | "md" | "lg";
  showToast?: boolean;
  className?: string;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showSpark, setShowSpark] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseBrowserClient();

    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user || cancelled) return;
      setUserId(data.user.id);
      const inList = await isInWatchlistDb(data.user.id, animeId);
      if (!cancelled) setSaved(inList);
    });

    return () => {
      cancelled = true;
    };
  }, [animeId]);

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!userId) {
      if (showToast) {
        toast.info("Masuk terlebih dahulu untuk menyimpan ke Watchlist");
      }
      return;
    }

    if (isBusy) return;
    setIsBusy(true);

    const nowSaved = await toggleWatchlistDb(userId, animeId, title, poster);
    setSaved(nowSaved);
    setIsBusy(false);

    if (nowSaved) {
      setShowSpark(true);
      setTimeout(() => setShowSpark(false), 900);
      if (showToast) {
        toast.success(`"${title}" disimpan ke Watchlist`, {
          description: "Dapat diakses di profil dan menu Watchlist.",
          icon: <Bookmark className="h-4 w-4 fill-primary text-primary" />,
        });
      }
    } else {
      if (showToast) {
        toast.info(`"${title}" dihapus dari Watchlist`);
      }
    }
  };

  const sizeClasses = {
    sm: "h-8 w-8 rounded-lg",
    md: "h-10 w-10 sm:h-11 sm:w-11 rounded-xl",
    lg: "h-12 w-12 rounded-2xl",
  }[size];

  const iconSizes = {
    sm: "h-3.5 w-3.5",
    md: "h-4 w-4",
    lg: "h-5 w-5",
  }[size];

  const isPillVariant = variant === "outline";

  return (
    <motion.button
      type="button"
      onClick={handleToggle}
      disabled={isBusy}
      whileTap={{ scale: 0.82 }}
      whileHover={{ scale: 1.08 }}
      transition={{ type: "spring", stiffness: 450, damping: 22 }}
      aria-label={saved ? "Hapus dari watchlist" : "Simpan ke watchlist"}
      title={saved ? "Tersimpan di Watchlist" : "Simpan ke Watchlist"}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center border transition-colors select-none cursor-pointer disabled:opacity-60",
        isPillVariant
          ? "gap-2 rounded-full px-5 py-3 text-sm font-bold"
          : sizeClasses,
        variant === "glass" &&
          "border-white/20 bg-black/40 text-white backdrop-blur-md hover:bg-black/60",
        variant === "solid" &&
          "border-border/80 bg-secondary/60 text-foreground hover:bg-secondary hover:text-primary",
        variant === "card-overlay" &&
          "border-white/25 bg-black/65 text-white/90 backdrop-blur-md hover:bg-black/85 hover:text-white shadow-md",
        variant === "outline" &&
          "border-border/80 bg-card text-foreground hover:border-primary/50 hover:text-primary",
        saved &&
          (variant === "card-overlay"
            ? "border-primary/80 bg-primary text-primary-foreground shadow-md shadow-primary/30"
            : "border-primary/50 text-primary bg-primary/10 shadow-xs"),
        className,
      )}
    >
      <motion.div
        key={saved ? "saved" : "unsaved"}
        initial={{ scale: 0.6, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
        className="flex items-center justify-center"
      >
        <Bookmark
          className={cn(iconSizes, "transition-transform", saved && "fill-current scale-110")}
        />
      </motion.div>

      {isPillVariant ? <span>{saved ? "Tersimpan" : "Watchlist"}</span> : null}

      <AnimatePresence>
        {showSpark ? (
          <>
            <motion.span
              initial={{ scale: 0.5, opacity: 0.8 }}
              animate={{ scale: 1.7, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="pointer-events-none absolute inset-0 rounded-xl border-2 border-primary"
            />
            <motion.span
              initial={{ scale: 0, opacity: 1, y: 0 }}
              animate={{ scale: 1, opacity: 0, y: -16 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="pointer-events-none absolute -top-1 flex items-center justify-center text-primary"
            >
              <Check className="h-3.5 w-3.5" />
            </motion.span>
          </>
        ) : null}
      </AnimatePresence>
    </motion.button>
  );
}
