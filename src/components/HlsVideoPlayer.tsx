"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Film, ExternalLink } from "lucide-react";

interface HlsVideoPlayerProps {
  title: string;
  poster: string;
  mp4Url: string | null;
  webmUrl: string | null;
  hlsUrl: string | null;
  storeUrl: string;
}

export function HlsVideoPlayer({
  title,
  poster,
  mp4Url,
  webmUrl,
  hlsUrl,
  storeUrl,
}: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
    const video = videoRef.current;
    if (!video) return;

    // mp4 または webm が直接ある場合はネイティブ <video> で再生
    if (mp4Url || webmUrl) {
      return;
    }

    if (!hlsUrl) {
      setHasError(true);
      return;
    }

    // Safari 等のネイティブ HLS 対応ブラウザ
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = hlsUrl;
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setHasError(true);
        }
      });
      return () => {
        hls.destroy();
      };
    }

    setHasError(true);
  }, [mp4Url, webmUrl, hlsUrl]);

  if (hasError) {
    return (
      <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-[#16273B] text-white">
        {poster && (
          <img
            src={poster}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
          <Film className="h-7 w-7 text-white/80" />
          <p className="text-xs font-medium text-white/90">
            この環境ではトレーラーを再生できませんでした
          </p>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/25"
          >
            Steamで視聴する
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      key={mp4Url || webmUrl || hlsUrl || title}
      controls
      playsInline
      preload="metadata"
      poster={poster || undefined}
      onError={() => setHasError(true)}
      className="aspect-video w-full rounded-2xl bg-black object-contain"
    >
      {mp4Url && <source src={mp4Url} type="video/mp4" />}
      {webmUrl && <source src={webmUrl} type="video/webm" />}
    </video>
  );
}
