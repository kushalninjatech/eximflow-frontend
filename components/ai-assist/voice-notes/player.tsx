"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { IconPause, IconPlay } from "@/components/ui/icons";

/** "0:48", "12:05": minutes and seconds of a recording (never longer than 10 minutes). */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export interface PlayerHandle {
  /** Jump to a position (ms) and play from there. */
  seek: (ms: number, play?: boolean) => void;
}

/**
 * Audio player with a scrubber and the position for transcript highlighting. When the recording can't be loaded
 * (demo data has no audio), it keeps time on its own so the transcript and evidence still follow along.
 */
export const VoicePlayer = forwardRef<PlayerHandle, { src: string; durationMs: number; onTime?: (ms: number) => void; label: string }>(function VoicePlayer({ src, durationMs, onTime, label }, ref) {
  const t = useT("purser");
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [simulated, setSimulated] = useState(false);
  const total = Math.max(durationMs, 1);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const update = useCallback(
    (ms: number) => {
      setPos(ms);
      onTime?.(ms);
    },
    [onTime],
  );

  const stopSim = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  };

  const play = useCallback(() => {
    if (simulated || !audio.current) {
      stopSim();
      const started = Date.now();
      const from = pos >= total ? 0 : pos;
      tick.current = setInterval(() => {
        const ms = Math.min(total, from + (Date.now() - started));
        update(ms);
        if (ms >= total) {
          stopSim();
          setPlaying(false);
        }
      }, 100);
      setPlaying(true);
      return;
    }
    void audio.current.play().then(
      () => setPlaying(true),
      () => {
        setSimulated(true);
        setPlaying(false);
      },
    );
  }, [pos, simulated, total, update]);

  const pause = useCallback(() => {
    stopSim();
    audio.current?.pause();
    setPlaying(false);
  }, []);

  useEffect(() => () => stopSim(), []);
  // A failed load switches to simulated time; start it if the person already pressed play.
  useEffect(() => {
    if (simulated && playing) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when switching modes
  }, [simulated]);

  useImperativeHandle(ref, () => ({
    seek: (ms, andPlay = true) => {
      const v = Math.max(0, Math.min(total, ms));
      if (audio.current && !simulated) audio.current.currentTime = v / 1000;
      update(v);
      if (andPlay) requestAnimationFrame(() => play());
    },
  }));

  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-subtle px-3 py-2.5">
      <audio
        ref={audio}
        src={src}
        preload="none"
        onError={() => setSimulated(true)}
        onTimeUpdate={(e) => update(Math.round(e.currentTarget.currentTime * 1000))}
        onEnded={() => setPlaying(false)}
        className="hidden"
      />
      <button
        type="button"
        onClick={playing ? pause : play}
        aria-label={playing ? t("voice.pause") : t("voice.play")}
        className="press flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink hover:bg-ink-2 max-md:size-11 pointer-coarse:size-11"
      >
        {playing ? <IconPause size={15} /> : <IconPlay size={15} className="translate-x-px" />}
      </button>
      <span className="mono w-10 shrink-0 text-end text-[12px] text-ink-3">{clock(pos)}</span>
      <input
        type="range"
        min={0}
        max={total}
        step={100}
        value={Math.min(pos, total)}
        aria-label={label}
        aria-valuetext={`${clock(pos)} / ${clock(total)}`}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (audio.current && !simulated) audio.current.currentTime = v / 1000;
          update(v);
        }}
        className={cn("h-1.5 min-w-0 flex-1 cursor-pointer accent-[var(--color-ink)]")}
      />
      <span className="mono w-10 shrink-0 text-[12px] text-ink-4">{clock(total)}</span>
    </div>
  );
});
