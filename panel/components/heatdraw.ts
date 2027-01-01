// Draws where people clicked, moved and scrolled on the page itself, from blue for a little to dark red for the most. Where things
// are on the page is found in the same way as on Bloodstat's own page, in ../../web/heat.js. It runs in a browser only.
import { pretty } from '@/lib/format.ts';
import { countedHeat, depthOf, HEAT_COLOURS, partOf, placesOf, shareAt, type Heat, type HeatKind, type Point } from '@/lib/heat.ts';
import { t } from '@/lib/i18n.ts';
import { momentOf, readRecording } from '@/lib/recording.ts';

interface Spot extends Partial<Point> { p: ReturnType<typeof placesOf>[number]; e?: Element; fx?: number; fy?: number; nr?: number; same?: boolean }

const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const div = (name: string, text = ''): HTMLDivElement => { const d = document.createElement('div'); d.className = name; d.textContent = text; return d; };

export interface HeatOptions {
  /** Gets a recording as text. */
  read: (id: string) => Promise<string>;
  /** Gets the page of the demo. */
  shop: () => Promise<string>;
  /** Everything is drawn. */
  onReady?: () => void;
}

// ---- The heat ----
/** The colour of every amount of heat, from 0 to 255, as red, green, blue and how much of the page it covers. */
const COLOURS = (() => {
  const out = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const at = i / 255;
    const k = Math.max(1, HEAT_COLOURS.findIndex((c) => c.at >= at));
    const [a, b] = [HEAT_COLOURS[k - 1]!, HEAT_COLOURS[k]!];
    const part = (at - a.at) / (b.at - a.at);
    for (let j = 0; j < 4; j++) out[i * 4 + j] = (a.rgba[j]! + (b.rgba[j]! - a.rgba[j]!) * part) * (j === 3 ? 255 : 1);
  }
  return out;
})();

/** A cloud around every place, and where they meet they add up. The warmest spot of the page has the last colour. */
function clouds(g: CanvasRenderingContext2D, points: Point[], moving: boolean, W: number, H: number, k: number): void {
  // A cloud has no sharp edges, so a small picture of it is enough.
  const q = Math.min(1 / 3, Math.sqrt(6e5 / (W * H)));
  const [w, h] = [Math.max(1, Math.round(W * q)), Math.max(1, Math.round(H * q))];
  const field = new Float32Array(w * h);
  const R = (moving ? 90 : 70) * q * clamp(W / 1000, 0.55, 1);
  for (const p of points) {
    const [cx, cy] = [p.x * k * q, p.y * k * q];
    const [x0, x1, y1] = [Math.max(0, Math.ceil(cx - R)), Math.min(w - 1, Math.floor(cx + R)), Math.min(h - 1, Math.floor(cy + R))];
    for (let y = Math.max(0, Math.ceil(cy - R)); y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const r = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (R * R);
      if (r > 0) field[y * w + x]! += p.n * r * r * r;
    }
  }
  let most = 0;
  for (const d of field) if (d > most) most = d;
  if (!most) return;
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const pen = small.getContext('2d')!;
  const image = pen.createImageData(w, h);
  for (let i = 0; i < field.length; i++) if (field[i]! > 0) {
    // Most places are much colder than the warmest one, and should still be seen.
    const c = Math.round(255 * (field[i]! / most) ** 0.5) * 4;
    for (let j = 0; j < 4; j++) image.data[i * 4 + j] = COLOURS[c + j]!;
  }
  pen.putImageData(image, 0, 0);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, g.canvas.width, g.canvas.height);
}

/** Every line of the page in the colour of how many came that far: the last colour for all of them, and the first for nobody. */
function bands(g: CanvasRenderingContext2D, points: Point[], W: number, H: number, k: number): void {
  const sorted = [...points].sort((a, b) => a.y - b.y);
  const all = sorted.reduce((sum, p) => sum + p.n, 0);
  if (!all) return;
  const q = g.canvas.height / H;
  const step = 4;
  let gone = 0;
  let i = 0;
  for (let y = 0; y < H; y += step) {
    for (; i < sorted.length && sorted[i]!.y * k < y; i++) gone += sorted[i]!.n;
    const c = Math.round(255 * (1 - gone / all)) * 4;
    g.fillStyle = `rgba(${COLOURS[c]}, ${COLOURS[c + 1]}, ${COLOURS[c + 2]}, 0.42)`;
    g.fillRect(0, Math.round(y * q), g.canvas.width, Math.round((y + step) * q) - Math.round(y * q));
  }
}

// ---- The page behind it. Nothing of the site can run: the frame allows no scripts, and neither does the panel. ----
async function fromRecording(under: HTMLElement, shot: Heat['shots'][number], read: HeatOptions['read']): Promise<HTMLIFrameElement | null> {
  const [{ Replayer }, text] = await Promise.all([import('@rrweb/replay'), read(shot.id)]);
  const found = momentOf(await readRecording(text, shot.window), shot.at);
  if (!found) return null;
  const player = new Replayer(found.events as never, { root: under, mouseTail: false, showWarning: false, loadTimeout: 2000, triggerFocus: false });
  await Promise.race([new Promise<void>((done) => { player.on('fullsnapshot-rebuilded', () => done()); }), wait(3000)]);
  player.pause(found.until - found.events[0]!.timestamp);
  await wait(60);
  if (player.iframe.contentDocument?.body?.childElementCount) return player.iframe;
  under.replaceChildren();
  return null;
}

async function fromShop(under: HTMLElement, { path, title, button }: NonNullable<Heat['shop']>, shop: HeatOptions['shop']): Promise<HTMLIFrameElement> {
  const f = document.createElement('iframe');
  f.sandbox.add('allow-same-origin');
  f.srcdoc = await shop();
  under.append(f);
  await new Promise((done) => { f.onload = done; });
  const doc = f.contentDocument!;
  const by = (id: string) => doc.getElementById(id);
  doc.querySelector('h1')!.textContent = title;
  by('go')!.textContent = button;
  by('big')!.append((by(path.slice(1)) ?? by('night-kit')!).firstElementChild!.cloneNode(true));
  return f;
}

/** Draws a heatmap into `box`, and returns how to take it away again. */
export function drawHeat(box: HTMLElement, heat: Heat, kind: HeatKind, { read, shop, onReady }: HeatOptions): () => void {
  let gone = false;
  const [sheet, under, canvas] = [div('bs-sheet'), div('bs-page'), document.createElement('canvas')];
  sheet.append(under, canvas);
  box.replaceChildren(sheet);
  const places = placesOf(heat);
  const undo: (() => void)[] = [];

  void (async () => {
    let frame: HTMLIFrameElement | null = null;
    let { width, height } = heat;
    for (const shot of heat.shots) {
      try { frame = await fromRecording(under, shot, read); } catch { under.replaceChildren(); }
      if (gone) return;
      if (frame) { width = shot.width; height = shot.height || height; break; }
    }
    if (!frame && heat.shop) frame = await fromShop(under, heat.shop, shop).catch(() => null);
    if (gone) return;
    if (!frame) {
      sheet.append(div('bs-why', !heat.record ? t('This page is empty because recording is off. Turn it on under Set up, and the page shows here after the next visit.')
        : heat.shots.length ? t('This page is empty because the start of its recordings is missing.')
        : heat.width < 768 ? t('This page is empty because no visit to it was recorded on a phone yet.') : t('This page is empty because no visit to it was recorded on a computer yet.')));
    }
    const doc = frame?.contentDocument ?? null;
    const view = doc?.defaultView ?? null;
    const size = (w: number, h: number, screen: number) => { frame!.style.width = `${w}px`; frame!.style.height = `${h}px`; doc!.documentElement.style.setProperty('--heat-vh', `${screen / 100}px`); };
    const long = (least: number) => clamp(Math.max(doc!.documentElement.scrollHeight, doc!.body?.scrollHeight ?? 0), least, 20_000);
    if (frame && doc) {
      frame.removeAttribute('width'); frame.removeAttribute('height'); frame.setAttribute('scrolling', 'no'); frame.tabIndex = -1; frame.title = t('The page');
      // The frame is as long as the page, so a part that is as high as the screen has to know how high that was.
      const px = (s: string) => s.replace(/(-?[\d.]+)[sdl]?vh\b/g, 'calc($1 * var(--heat-vh))');
      const fix = (rules: CSSRuleList) => {
        for (const r of rules as unknown as Iterable<CSSRule & { cssRules?: CSSRuleList; style?: CSSStyleDeclaration }>) {
          if (r.cssRules?.length) fix(r.cssRules);
          if (r.style?.cssText.includes('vh')) r.style.cssText = px(r.style.cssText);
        }
      };
      for (const s of [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])]) try { fix(s.cssRules); } catch { /* A file of another website. */ }
      for (const e of doc.querySelectorAll<HTMLElement>('[style*="vh"]')) e.style.cssText = px(e.style.cssText);
    }

    // ---- Every place on that page. People have screens of all sizes, so the page is laid out for each of the usual ----
    // ---- ones, to see what stood at that place, and the heat goes to where the same thing is now.                 ----
    let points: Point[] = [];
    let end = height;
    const inside = (e: Element, x: number, y: number) => { const r = e.getBoundingClientRect(); return { e, fx: r.width ? (x - r.left) / r.width : 0, fy: r.height ? (y - r.top) / r.height : 0 }; };
    const locate = () => {
      if (!frame || !doc || !view) {
        points = places.map((p) => ({ x: (p.x / p.w) * width, y: p.fixed === 2 ? height - p.y : p.y, n: p.n }));
        end = Math.max(height, points.reduce((most, p) => Math.max(most, p.y + 60), 0));
        return;
      }
      const sums = heat.sizes.map(([w, h], i) => ({ i, w, h, n: 0 }));
      for (const p of places) sums[p.s]!.n += p.n;
      const usual = [...sums].sort((a, b) => b.n - a.n).slice(0, 14);
      const away = (a: { w: number; h: number }, s: { w: number; h: number }) => Math.abs(a.w - s.w) * 5 + Math.abs(a.h - s.h);
      const closest = sums.map((s) => usual.reduce((a, b) => (away(b, s) < away(a, s) ? b : a)).i);
      const lengths = new Map<number, number>();
      const found: Spot[] = [];
      for (const { i: nr, w, h } of usual) {
        const list = places.filter((p) => closest[p.s] === nr);
        if (!list.length) continue;
        size(w, h, h);
        lengths.set(nr, long(h));
        if (kind === 'scrolling') { for (const p of list) found.push({ p, nr }); continue; }
        const xOf = (p: { x: number; w: number }) => (p.x / p.w) * w;
        const topOf = (e: Element) => Number.parseFloat(view.getComputedStyle(e).top) || 0;
        const still = list.some((p) => p.fixed) ? [...doc.querySelectorAll('body *')].filter((e) => /fixed|sticky/.test(view.getComputedStyle(e).position)) : [];
        for (const p of list) if (p.fixed) {
          const y = p.fixed === 2 ? h - p.y : p.y;
          const hit = doc.elementFromPoint(xOf(p), y);
          const stuck = still.some((e) => e.contains(hit)) ? null : still.find((e) => { const r = e.getBoundingClientRect(); const top = topOf(e); return xOf(p) >= r.left && xOf(p) <= r.right && y >= top && y <= top + r.height; });
          if (stuck) found.push({ p, ...inside(stuck, xOf(p), stuck.getBoundingClientRect().top + y - topOf(stuck)) });
          else found.push({ p, nr, ...(hit ? inside(hit, xOf(p), y) : {}) });
        }
        const same = w === width && h === height;
        size(w, lengths.get(nr)!, h);
        for (const [i, p] of list.entries()) if (!p.fixed) {
          const hit = same || i > 8000 ? null : doc.elementFromPoint(xOf(p), p.y);
          found.push(hit && hit !== doc.documentElement && hit !== doc.body ? { p, ...inside(hit, xOf(p), p.y) } : { p, nr, same });
        }
      }
      size(width, height, height);
      end = long(height);
      size(width, end, height);
      const boxes = new Map<Element, DOMRect>();
      const of = (e: Element) => { const known = boxes.get(e) ?? e.getBoundingClientRect(); boxes.set(e, known); return known; };
      points = found.map(({ p, nr, same, e, fx, fy }) => {
        const r = e && of(e);
        const at = r?.width ? { x: r.left + fx! * r.width, y: r.top + fy! * r.height } : { x: (p.x / p.w) * width, y: same || nr === undefined ? p.y : (p.y * end) / lengths.get(nr)! };
        return { x: clamp(at.x, 0, width), y: clamp(at.y, 0, end), n: p.n };
      });
    };

    let scale = 1;
    const draw = () => {
      if (!box.clientWidth) return;
      scale = Math.min(1, box.clientWidth / width);
      const [W, H] = [Math.round(width * scale), Math.round(end * scale)];
      const q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4e6 / (W * H)), 16_000 / H);
      Object.assign(sheet.style, { width: `${W}px`, height: `${H}px` });
      Object.assign(under.style, { width: `${width}px`, height: `${end}px`, transform: `scale(${scale})` });
      canvas.width = Math.round(W * q);
      canvas.height = Math.round(H * q);
      const g = canvas.getContext('2d')!;
      sheet.querySelectorAll('.bs-depth').forEach((e) => e.remove());
      if (kind !== 'scrolling') return clouds(g, points, kind === 'movement', W, H, scale);
      bands(g, points, W, H, scale);
      for (const part of [0.75, 0.5, 0.25]) {
        const y = depthOf(points, part);
        if (!y || y > end - 30 || (y - height) * scale < 20) continue;
        const line = div('bs-depth');
        line.style.top = `${y * scale}px`;
        line.append(div('', t('{share} got this far', { share: partOf(part, 1) })));
        sheet.append(line);
      }
    };
    const again = () => { if (!gone) { locate(); draw(); } };
    again();
    let later: ReturnType<typeof setTimeout> | undefined;
    const soon = (f: () => void) => { clearTimeout(later); later = setTimeout(f, 120); };
    undo.push(() => clearTimeout(later));
    // A page gets longer when its pictures come in.
    doc?.addEventListener('load', () => soon(again), true);
    void doc?.fonts?.ready.then(() => soon(again));
    let was = box.clientWidth;
    const watch = new ResizeObserver(() => { if (box.clientWidth !== was) { was = box.clientWidth; soon(draw); } });
    watch.observe(box);
    undo.push(() => watch.disconnect());

    // ---- The number at a place ----
    const [mark, tip] = [div('bs-ring'), div('bs-tip')];
    const hide = () => { mark.remove(); tip.remove(); };
    const show = (e: PointerEvent) => {
      const r = sheet.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      const [px, py] = [x / scale, y / scale];
      if (x < 0 || y < 0 || x > r.width || y > r.height) return hide();
      let n = 0;
      let { all } = heat;
      let area: [number, number, number, number] = [0, py, width, 0];
      let name = '';
      if (kind === 'scrolling') ({ n, all } = shareAt(points, py));
      else {
        // A button counts as a whole. Elsewhere it is what is close by.
        const thing = kind === 'movement' ? null : doc?.elementFromPoint(px, py)?.closest<HTMLElement>('a, button, input, select, textarea, label, summary, [role=button]');
        const b = thing?.getBoundingClientRect();
        const near = 24 / scale;
        if (thing && b && b.width * b.height < (width * height) / 3) {
          for (const p of points) if (p.x >= b.left - 1 && p.x <= b.right + 1 && p.y >= b.top - 1 && p.y <= b.bottom + 1) n += p.n;
          area = [b.left, b.top, b.width, b.height];
          name = (thing.innerText || thing.getAttribute('aria-label') || thing.getAttribute('placeholder') || '').trim().split('\n')[0]!.slice(0, 40);
        }
        if (!n) {
          for (const p of points) if (Math.hypot(p.x - px, p.y - py) <= near) n += p.n;
          area = [px - near, py - near, near * 2, near * 2];
          name = '';
        }
        if (!n) return hide();
      }
      mark.className = kind === 'scrolling' ? 'bs-ring bs-level' : name || area[2] !== area[3] ? 'bs-ring' : 'bs-ring bs-round';
      Object.assign(mark.style, { left: `${area[0] * scale}px`, top: `${area[1] * scale}px`, width: `${area[2] * scale}px`, height: `${area[3] * scale}px` });
      const part = partOf(n, all);
      tip.replaceChildren(
        div('bs-strong', kind === 'scrolling' ? part : name ? `${name}: ${part}` : countedHeat(kind, n)),
        div('', kind === 'scrolling' ? t('got this far, {n} of {all}', { n: pretty(n), all: countedHeat(kind, all) }) : name ? countedHeat(kind, n) : t('{share} of all on this page', { share: part })));
      sheet.append(mark, tip);
      // What is written at a thing stands on its box, so that it covers neither the thing nor what is around it.
      if (name) Object.assign(tip.style, { left: `${clamp(area[0] * scale - 2, 4, Math.max(4, r.width - tip.offsetWidth - 4))}px`, top: `${area[1] * scale > tip.offsetHeight + 6 ? area[1] * scale - tip.offsetHeight - 2 : (area[1] + area[3]) * scale + 2}px` });
      else tip.style.left = `${clamp(x + 16 + tip.offsetWidth > r.width ? x - 16 - tip.offsetWidth : x + 16, 4, Math.max(4, r.width - tip.offsetWidth - 4))}px`;
      if (!name) tip.style.top = `${clamp(y - tip.offsetHeight - 12, 4, r.height)}px`;
    };
    sheet.addEventListener('pointermove', show);
    sheet.addEventListener('pointerdown', show);
    sheet.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    onReady?.();
  })();
  return () => { gone = true; for (const f of undo) f(); box.replaceChildren(); };
}
