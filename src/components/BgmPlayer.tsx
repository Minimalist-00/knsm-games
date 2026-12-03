"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";

const VIDEO_ID = "QHtuhQHxZ0M";
const TRACK_TITLE = "Emerald Lakeside (Calm)";
const KEY_ENABLED = "knsm_bgm_enabled";
const KEY_VOLUME = "knsm_bgm_volume";
const DEFAULT_VOLUME = 15;
const DUCKED_VOLUME = 5;

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (v: number) => void;
  destroy: () => void;
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: Record<string, unknown>,
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYouTubeApi(): Promise<YTNamespace> {
  return new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT) resolve(window.YT);
    };
    if (!document.getElementById("yt-iframe-api")) {
      const s = document.createElement("script");
      s.id = "yt-iframe-api";
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      document.head.appendChild(s);
    }
  });
}

interface BgmPlayerProps {
  /** 他の動画を再生し得る画面が開いている間は true（BGMを一時停止） */
  suspended: boolean;
}

export function BgmPlayer({ suspended }: BgmPlayerProps) {
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [activated, setActivated] = useState(false);
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const volumeRef = useRef(DEFAULT_VOLUME);

  // 保存値の復元
  useEffect(() => {
    try {
      const e = localStorage.getItem(KEY_ENABLED) === "true";
      const v = Number(localStorage.getItem(KEY_VOLUME));
      const vol =
        localStorage.getItem(KEY_VOLUME) !== null && Number.isFinite(v)
          ? Math.min(100, Math.max(0, v))
          : DEFAULT_VOLUME;
      setEnabled(e);
      setVolume(vol);
      volumeRef.current = vol;
    } catch {
      /* ignore */
    }
  }, []);

  // スマホ幅では音量15%固定・ポップオーバー無効
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const apply = () => {
      setIsMobile(mq.matches);
      if (mq.matches) setOpen(false);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 前回ONなら最初のクリック/タップで再開
  useEffect(() => {
    if (activated) return;
    const onFirst = () => setActivated(true);
    window.addEventListener("pointerdown", onFirst, { once: true });
    return () => window.removeEventListener("pointerdown", onFirst);
  }, [activated]);

  // プレイヤー生成
  useEffect(() => {
    let cancelled = false;
    loadYouTubeApi().then((YT) => {
      if (cancelled || !mountRef.current) return;
      playerRef.current = new YT.Player(mountRef.current, {
        width: "200",
        height: "113",
        videoId: VIDEO_ID,
        playerVars: {
          loop: 1,
          playlist: VIDEO_ID,
          controls: 0,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
        },
        events: {
          onReady: () => {
            if (cancelled) return;
            try {
              playerRef.current?.setVolume(volumeRef.current);
            } catch {
              /* ignore */
            }
            setReady(true);
          },
          onStateChange: (ev: { data: number }) => {
            if (ev.data === 0) {
              try {
                playerRef.current?.playVideo();
              } catch {
                /* ignore */
              }
            }
            setPlaying(ev.data === 1 || ev.data === 3);
          },
        },
      });
    });
    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
  }, []);

  // 再生/停止の同期
  useEffect(() => {
    const p = playerRef.current;
    if (!ready || !p) return;
    try {
      if (enabled && activated) p.playVideo();
      else p.pauseVideo();
    } catch {
      /* 自動再生ブロック等は無視 */
    }
  }, [enabled, activated, ready]);

  // 音量反映
  useEffect(() => {
    const base = isMobile ? DEFAULT_VOLUME : volume;
    // 詳細モーダル表示中は 5% に下げ、閉じたら元の音量へ戻す
    const eff = suspended ? Math.min(DUCKED_VOLUME, base) : base;
    volumeRef.current = eff;
    try {
      playerRef.current?.setVolume(eff);
    } catch {
      /* ignore */
    }
  }, [volume, ready, isMobile, suspended]);

  // ポップオーバー外クリックで閉じる
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const toggle = useCallback(() => {
    const next = !enabled;
    setEnabled(next);
    setActivated(true);
    try {
      localStorage.setItem(KEY_ENABLED, String(next));
    } catch {
      /* ignore */
    }
    try {
      if (next) playerRef.current?.playVideo();
    } catch {
      /* ignore */
    }
  }, [enabled]);

  const onVolume = (v: number) => {
    setVolume(v);
    try {
      localStorage.setItem(KEY_VOLUME, String(v));
    } catch {
      /* ignore */
    }
  };

  const active = enabled && playing;

  return (
    <div ref={containerRef} className="relative">
      <div className="inline-flex h-8 items-center overflow-hidden rounded-full border border-[#E2ECF7] bg-[#FAFDFE] sm:h-9">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={enabled}
          aria-label={enabled ? "BGMをOFFにする" : "BGMをONにする"}
          title={enabled ? "BGM ON" : "BGM OFF"}
          className={`inline-flex h-full items-center gap-1.5 pl-2.5 pr-2 text-xs font-semibold transition active:scale-95 ${
            enabled ? "text-[#2B5D95]" : "text-[#7A92AD]"
          }`}
        >
          <Music
            className={`h-4 w-4 ${enabled ? "text-[#5D9FE9]" : ""} ${
              active ? "bgm-glow" : ""
            }`}
          />
          {active ? (
            <span className="flex h-3 items-end gap-[2px]" aria-hidden>
              <span className="bgm-bar" />
              <span className="bgm-bar" style={{ animationDelay: "0.2s" }} />
              <span className="bgm-bar" style={{ animationDelay: "0.4s" }} />
            </span>
          ) : null}
          <span className="hidden sm:inline">{enabled ? "ON" : "OFF"}</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="BGMの音量とプレイヤーを開く"
          aria-expanded={open}
          className="hidden h-full items-center border-l border-[#E2ECF7] px-2 sm:inline-flex text-[#7A92AD] transition hover:bg-[#F2F7FE]"
        >
          {volume === 0 ? (
            <VolumeX className="h-3.5 w-3.5" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* プレイヤーは常時マウント（display:none にしない）。閉じている時は透明化のみ */}
      <div
        className={`absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl border border-[#DCE8F6] bg-white p-3 shadow-[0_14px_36px_-8px_rgba(60,105,160,0.28)] transition-opacity ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!open}
      >
        <p className="truncate text-[11px] font-bold text-[#7A92AD]">
          ♪ {TRACK_TITLE}
        </p>
        <div className="mt-2 h-[113px] w-[200px] overflow-hidden rounded-lg bg-[#EAF3FE]">
          <div ref={mountRef} />
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#5D9FE9]" />
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => onVolume(Number(e.target.value))}
            aria-label="BGM音量"
            className="h-1 min-w-0 flex-1 cursor-pointer accent-[#5D9FE9]"
          />
          <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-[#5B7896]">
            {volume}%
          </span>
        </div>
      </div>
    </div>
  );
}
