'use dom';

// Plays a recording. It is a website again, so on a phone this part runs in a browser inside the app. The buttons are
// outside, in ../app/replay.tsx.
import type { Replayer } from '@rrweb/replay';
import type { DOMProps } from 'expo/dom';
import { useEffect, useRef, useState } from 'react';
import { consoleOf, isPlayable, readRecording, type ConsoleLine } from '@/lib/recording.ts';

/** When it began, how long it is in milliseconds, and what the page wrote to its console. Null if it can't be played. */
export type Played = { start: number; total: number; lines: ConsoleLine[] } | null;

interface PlayerProps {
  dom?: DOMProps;
  /** Which recording it is. On a phone every other value is a new one each time, also if it is the same. */
  id: string;
  read: () => Promise<string>;
  playing: boolean;
  speed: number;
  /** Goes to a moment, in milliseconds from the start. `n` is another number each time. */
  jump: { to: number; n: number };
  onReady: (played: Played) => Promise<void>;
  onTime: (ms: number) => Promise<void>;
  onEnd: () => Promise<void>;
  onPress: () => Promise<void>;
  /** What stands there while a quiet part goes by quickly. */
  quiet: string;
  /** It fills the screen of its own browser, and not a part of the page. */
  alone: boolean;
}

const STYLE = `
body { margin: 0 }
.bs-stage { inset: 0; overflow: hidden; background: #1d0a20; cursor: pointer }
.bs-stage .replayer-wrapper { position: absolute; transform-origin: 0 0; background: #fff }
.bs-stage iframe { border: 0; display: block; background: #fff; pointer-events: none }
.bs-stage .replayer-mouse { position: absolute; width: 30px; height: 30px; transition: left .05s linear, top .05s linear; background: no-repeat 0 0 / contain url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M3 1l13 10-6 .7L7 18z' fill='%23c8102e' stroke='%23fff' stroke-width='1.5'/%3E%3C/svg%3E") }
.bs-stage .replayer-mouse.active::after { content: ""; position: absolute; left: -20px; top: -20px; width: 48px; height: 48px; border-radius: 50%; background: #c8102e; animation: bs-tap .45s ease-out forwards }
.bs-stage .replayer-mouse.touch-device { background: none; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; border: 3px solid #c8102e00 }
.bs-stage .replayer-mouse.touch-device.touch-active { border-color: #c8102e; background: #c8102e55 }
.bs-stage .replayer-mouse-tail { position: absolute; pointer-events: none }
.bs-quiet { position: absolute; right: 12px; top: 12px; z-index: 2; padding: 4px 10px; border-radius: 999px; background: #000a; color: #fff; font: 600 13px system-ui, sans-serif }
@keyframes bs-tap { from { opacity: .7; transform: scale(.3) } to { opacity: 0; transform: scale(1.3) } }
`;

export default function Player({ id, read, playing, speed, jump, onReady, onTime, onEnd, onPress, quiet, alone }: PlayerProps) {
  const root = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<Replayer | null>(null);
  const [skipping, setSkipping] = useState(false);
  const last = useRef(-1);
  const on = useRef({ read, onReady, onTime, onEnd });
  on.current = { read, onReady, onTime, onEnd };

  useEffect(() => {
    const box = root.current!;
    let gone = false;
    let made: Replayer | null = null;
    let watch: ResizeObserver | null = null;
    void (async () => {
      // It is large, and only this page needs it.
      const [{ Replayer: Make }, all] = await Promise.all([import('@rrweb/replay'), on.current.read().then((text) => readRecording(text))]);
      if (gone) return;
      if (!isPlayable(all)) return void on.current.onReady(null);
      const start = all[0]!.timestamp;
      const p = made = new Make(all as never, {
        root: box, skipInactive: true, inactivePeriodThreshold: 5000, mouseTail: { strokeStyle: '#c8102e' }, showWarning: false, UNSAFE_replayCanvas: false, speed: 1,
        // The page in it would take the keyboard away from this one.
        triggerFocus: false,
      });
      const fit = () => {
        const { offsetWidth: w, offsetHeight: h } = p.iframe;
        if (!w || !h) return;
        const k = Math.min(box.clientWidth / w, box.clientHeight / h, 1.5);
        Object.assign(p.wrapper.style, { width: `${w}px`, height: `${h}px`, transform: `scale(${k})`, left: `${(box.clientWidth - w * k) / 2}px`, top: `${(box.clientHeight - h * k) / 2}px` });
      };
      p.on('resize', fit);
      p.on('fullsnapshot-rebuilded', fit);
      p.on('finish', () => void on.current.onEnd());
      p.on('skip-start', () => setSkipping(true));
      p.on('skip-end', () => setSkipping(false));
      watch = new ResizeObserver(fit);
      watch.observe(box);
      setPlayer(p);
      void on.current.onReady({ start, total: Math.max(1, all.at(-1)!.timestamp - start), lines: consoleOf(all) });
    })().catch(() => { if (!gone) void on.current.onReady(null); });
    return () => { gone = true; watch?.disconnect(); made?.destroy(); box.replaceChildren(); };
  }, [id]);

  useEffect(() => { player?.setConfig({ speed }); }, [player, speed]);

  useEffect(() => {
    if (!player) return;
    const at = jump.n === last.current ? player.getCurrentTime() : jump.to;
    last.current = jump.n;
    if (playing) player.play(at);
    else { player.pause(at); setSkipping(false); }
    void on.current.onTime(at);
    if (!playing) return;
    const timer = setInterval(() => void on.current.onTime(player.getCurrentTime()), 200);
    return () => clearInterval(timer);
  }, [player, playing, jump.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <style>{STYLE}</style>
      <div className="bs-stage" style={{ position: alone ? 'fixed' : 'absolute' }} onClick={() => void onPress()}>
        <div ref={root} style={{ position: 'absolute', inset: 0 }} />
        {skipping && playing ? <div className="bs-quiet">{quiet}</div> : null}
      </div>
    </>
  );
}
