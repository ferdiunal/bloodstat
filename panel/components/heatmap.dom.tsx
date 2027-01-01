'use dom';

// A heatmap on the page that it is about. That page is a website, so on a phone this part runs in a browser inside the app.
import type { DOMProps } from 'expo/dom';
import { useEffect, useRef, useState } from 'react';
import type { Heat, HeatKind } from '@/lib/heat.ts';
import { setLanguage, type Language } from '@/lib/i18n.ts';
import { drawHeat } from './heatdraw.ts';

interface HeatmapProps {
  dom?: DOMProps;
  /** Another one for every other heat. On a phone every other value is a new one each time, also if it is the same. */
  id: string;
  heat: Heat;
  kind: HeatKind;
  /** On a phone this part knows nothing of the rest of the app. */
  language: Language;
  read: (id: string) => Promise<string>;
  shop: () => Promise<string>;
}

const STYLE = `
body { margin: 0 }
.bs-heat { width: 100%; overflow: hidden; font: 400 14px system-ui, sans-serif }
.bs-sheet { position: relative; margin: 0 auto; min-height: 300px; overflow: hidden; background: #fff; touch-action: pan-y; cursor: crosshair; color: #2b0b2e }
.bs-sheet .bs-page { position: absolute; left: 0; top: 0; transform-origin: 0 0; pointer-events: none; filter: saturate(.7) }
.bs-sheet .bs-page::after { content: ""; position: absolute; inset: 0; background: #6d5ef01f }
.bs-sheet .replayer-wrapper { position: static }
.bs-sheet .replayer-mouse, .bs-sheet .replayer-mouse-tail { display: none }
.bs-sheet iframe { border: 0; display: block; background: #fff }
.bs-sheet canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
.bs-why { position: absolute; left: 0; right: 0; top: 0; padding: 14px 18px; color: #6b5a7d }
.bs-ring { position: absolute; pointer-events: none; border-radius: 6px; box-shadow: 0 0 0 2px #6d5ef0, 0 0 0 3px #fff8 }
.bs-round { border-radius: 50% }
.bs-level { border-radius: 0; box-shadow: 0 0 0 1px #4b3fd0, 0 0 0 2px #fff }
.bs-tip { position: absolute; z-index: 2; pointer-events: none; width: max-content; max-width: calc(100% - 8px); padding: 8px 12px; border-radius: 6px; background: #5b4be0; color: #fff; font-size: 13px; line-height: 1.4; white-space: nowrap }
.bs-strong { font-weight: 700; font-size: 15px }
.bs-depth { position: absolute; left: 0; right: 0; border-top: 1.5px dashed #3b2fb0; pointer-events: none }
.bs-depth div { position: absolute; right: 8px; top: 6px; background: #5b4be0; color: #fff; border-radius: 6px; padding: 2px 9px; font-size: 13px; font-weight: 600 }
.bs-waiting { padding: 60px 18px; text-align: center; color: #6b5a7d; background: #fff }
`;

export default function Heatmap({ id, heat, kind, language, read, shop }: HeatmapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLanguage(language);
    setReady(false);
    return drawHeat(box.current!, heat, kind, { read, shop, onReady: () => setReady(true) });
  }, [id, language]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <style>{STYLE}</style>
      <div className="bs-heat" ref={box} data-ready={ready ? '' : undefined} style={{ opacity: ready ? 1 : 0.4, transition: 'opacity .2s' }} />
    </>
  );
}
