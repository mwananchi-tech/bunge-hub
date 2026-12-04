import { useEffect, useRef } from "react";

import { youtubeId } from "~/lib/youtube";

/**
 * Minimal typings for the YouTube IFrame Player API. Only the surface this
 * app uses is declared.
 */
type YTPlayer = {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  getCurrentTime: () => number;
  destroy: () => void;
};

type YTNamespace = {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
      };
    }
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

/** Load the IFrame API script once per page; resolves with window.YT. */
function loadIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiLoadPromise;
}

export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const twoDigits = (n: number) => n.toString().padStart(2, "0");
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}`
    : `${minutes}:${twoDigits(seconds)}`;
}

/** Keep ?t= in the URL shareable without spamming the history stack. */
function updateUrlTimestamp(ms: number) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("t", Math.floor(ms / 1000).toString());
  window.history.replaceState(null, "", url);
}

/**
 * The sitting page's embedded stream. Owns the YouTube player, polls the
 * playhead so the transcript can follow along in reverse, and hands the
 * parent a seek function for the timestamp chips.
 */
export function SittingVideoPlayer({
  youtubeUrl,
  startSeconds,
  onReady,
  onTimeUpdate,
}: {
  youtubeUrl: string;
  startSeconds: number | null;
  onReady?: (seekTo: (ms: number) => void) => void;
  onTimeUpdate?: (ms: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  // Keep the latest callbacks without re-creating the player.
  const callbacksRef = useRef({ onReady, onTimeUpdate });
  useEffect(() => {
    callbacksRef.current = { onReady, onTimeUpdate };
  });

  const videoId = youtubeId(youtubeUrl);

  useEffect(() => {
    if (!containerRef.current || !videoId) return;
    let poll: ReturnType<typeof setInterval> | null = null;
    let destroyed = false;

    loadIframeApi().then((YT) => {
      if (destroyed || !containerRef.current) return;
      const player = new YT.Player(containerRef.current, {
        videoId,
        playerVars: {
          ...(startSeconds ? { start: Math.floor(startSeconds) } : {}),
          rel: 0,
        },
        events: {
          onReady: (event) => {
            playerRef.current = event.target;
            callbacksRef.current.onReady?.((ms: number) => {
              const target = event.target;
              target.seekTo(ms / 1000, true);
              target.playVideo();
              updateUrlTimestamp(ms);
            });
            poll = setInterval(() => {
              const player = playerRef.current;
              if (!player) return;
              const seconds = player.getCurrentTime();
              if (seconds > 0) {
                callbacksRef.current.onTimeUpdate?.(seconds * 1000);
              }
            }, 500);
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      destroyed = true;
      if (poll) clearInterval(poll);
      playerRef.current?.destroy();
    };
  }, [videoId, startSeconds]);

  if (!videoId) return null;

  return (
    <div className="aspect-video overflow-hidden rounded-xl border border-border bg-surface">
      {/* The API replaces this div with the iframe; a key keeps React from
          fighting the replacement. */}
      <div key={videoId} ref={containerRef} className="h-full w-full" />
    </div>
  );
}
