import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import videojs from "video.js";
import type Player from "video.js/dist/types/player";
import "video.js/dist/video-js.css";
import { Loader2, AlertTriangle, ExternalLink, Maximize, Minimize } from "lucide-react";

function isDirectSource(url: string) {
  return /\.(m3u8|mp4)(\?|$)/i.test(url);
}

export interface VideoPlayerHandle {
  /** True only when the current source is a directly-controllable video.js player (mp4/m3u8), not a cross-origin iframe. */
  canControl: boolean;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  getCurrentTime: () => number | null;
}

const NativePlayer = forwardRef<VideoPlayerHandle, { src: string; overlay?: React.ReactNode }>(
  ({ src, overlay }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<Player | null>(null);
    // The DOM node video.js actually puts into fullscreen (player.el()).
    // Portal the overlay into it so the overlay stays visible in fullscreen
    // instead of disappearing (fullscreen only shows that one element's subtree).
    const [fullscreenTarget, setFullscreenTarget] = useState<HTMLElement | null>(null);

    useEffect(() => {
      if (!containerRef.current) return;
      const element = document.createElement("video-js");
      element.classList.add("vjs-big-play-centered", "h-full", "w-full");
      containerRef.current.appendChild(element);

      const player = videojs(element, {
        controls: true,
        fluid: false,
        preload: "auto",
        playsinline: true,
        sources: [{ src, type: src.includes(".m3u8") ? "application/x-mpegURL" : "video/mp4" }],
      });
      playerRef.current = player;
      setFullscreenTarget(player.el() as HTMLElement);

      return () => {
        player.dispose();
        playerRef.current = null;
        setFullscreenTarget(null);
      };
    }, [src]);

    useImperativeHandle(
      ref,
      () => ({
        canControl: true,
        play: () => playerRef.current?.play(),
        pause: () => playerRef.current?.pause(),
        seekTo: (seconds: number) => playerRef.current?.currentTime(seconds),
        getCurrentTime: () => playerRef.current?.currentTime() ?? null,
      }),
      [],
    );

    return (
      <>
        <div ref={containerRef} className="h-full w-full" data-vjs-player />
        {/* Portal the overlay chat into video.js's own root element -- that's
            the exact node the Fullscreen API expands, so anything rendered
            as its child (via this portal) stays visible in fullscreen too. */}
        {fullscreenTarget && overlay ? createPortal(overlay, fullscreenTarget) : null}
      </>
    );
  },
);
NativePlayer.displayName = "NativePlayer";

export const VideoPlayer = forwardRef<
  VideoPlayerHandle,
  {
    src: string | null;
    onToggleTheater?: () => void;
    isTheater?: boolean;
    /** Rendered inside the 16:9 video frame itself (e.g. an overlay chat panel), so it stays confined to the video area and not the footer row below it. */
    overlay?: React.ReactNode;
  }
>(function VideoPlayer({ src, onToggleTheater, isTheater = false, overlay }, ref) {
  const [hasError, setHasError] = useState(false);
  const nativeRef = useRef<VideoPlayerHandle>(null);

  useImperativeHandle(
    ref,
    () => ({
      canControl: Boolean(src && isDirectSource(src)),
      play: () => nativeRef.current?.play(),
      pause: () => nativeRef.current?.pause(),
      seekTo: (seconds: number) => nativeRef.current?.seekTo(seconds),
      getCurrentTime: () => nativeRef.current?.getCurrentTime() ?? null,
    }),
    [src],
  );

  useEffect(() => {
    setHasError(false);
  }, [src]);

  return (
    <div className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border/80 bg-black shadow-2xl">
        {!src ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span>Menyiapkan pemutar video...</span>
          </div>
        ) : isDirectSource(src) ? (
          <NativePlayer ref={nativeRef} src={src} overlay={overlay} />
        ) : hasError ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
            <AlertTriangle className="h-10 w-10 text-amber-500" />
            <p className="max-w-md text-sm">
              Pemutar video mengalami kendala saat dimuat di dalam bingkai ini.
            </p>
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              <ExternalLink className="h-4 w-4" />
              Buka Stream di Tab Baru
            </a>
          </div>
        ) : (
          <iframe
            key={src}
            src={src}
            title="Pemutar video"
            className="h-full w-full border-0"
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="no-referrer"
            onError={() => setHasError(true)}
          />
        )}
        {/* For video.js sources the overlay is portaled inside NativePlayer
            itself (see above) so it survives fullscreen. For every other
            state (loading/error/iframe) there's no video.js fullscreen
            element to portal into, so render it here as a normal sibling. */}
        {!(src && isDirectSource(src)) ? overlay : null}
      </div>

      {src ? (
        <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Player Aktif
          </span>
          <div className="flex items-center gap-2">
            {onToggleTheater ? (
              <button
                onClick={onToggleTheater}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-card-foreground transition hover:bg-accent"
              >
                {isTheater ? (
                  <Minimize className="h-3.5 w-3.5" />
                ) : (
                  <Maximize className="h-3.5 w-3.5" />
                )}
                {isTheater ? "Tampilan Normal" : "Mode Bioskop"}
              </button>
            ) : null}
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-card-foreground transition hover:bg-accent hover:text-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka di Tab Baru
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
});
