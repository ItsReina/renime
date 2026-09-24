import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { signInWithGoogle, signInWithGithub } from "@/lib/auth";
import { Play } from "lucide-react";

export function LoginModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm overflow-hidden border border-border/80 bg-background/95 p-0 backdrop-blur-2xl sm:rounded-3xl shadow-2xl">
        <div className="flex flex-col items-center gap-5 p-6 sm:p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30">
            <Play className="h-6 w-6 fill-current ml-0.5" />
          </div>

          <div className="space-y-1.5">
            <DialogTitle className="font-display text-lg font-black text-foreground">
              Masuk ke Renime
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Simpan watchlist, riwayat, dan mulai nobar bareng teman.
            </DialogDescription>
          </div>

          <div className="flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border/80 bg-secondary/60 px-4 text-sm font-semibold text-foreground transition-all hover:bg-secondary active:scale-98 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Lanjutkan dengan Google</span>
            </button>

            <button
              type="button"
              onClick={signInWithGithub}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border/80 bg-secondary/60 px-4 text-sm font-semibold text-foreground transition-all hover:bg-secondary active:scale-98 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-foreground">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.09 3.29 9.4 7.86 10.93.57.1.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.75 2.7 1.25 3.36.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.73.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .3.21.66.8.55A10.51 10.51 0 0 0 23.5 12c0-6.35-5.15-11.5-11.5-11.5z" />
              </svg>
              <span>Lanjutkan dengan GitHub</span>
            </button>
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Dengan masuk, kamu menyetujui bahwa data profil dasar (nama & foto) akan disimpan.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
