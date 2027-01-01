import { AreaChart, type AreaChartDatum } from 'panelui-native/components/area-chart';
import { HeatmapChart } from 'panelui-native/components/heatmap-chart';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, View, type PointerEvent, type ViewProps } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { dayName, hourName, pretty, short } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { DAY, marksOf } from '@/lib/time.ts';
import { useInk } from './theme.ts';

const WEB = Platform.OS === 'web';
/** Where PanelUI puts the plot in an area chart with a y-axis. */
const PLOT = { top: 12, right: 10, bottom: 22, left: 44 };
// How wide a name below the chart may be.
const MARK = 64;

export type Colour = 1 | 2 | 3 | 4 | 5;
export interface Curve { key: string; name: string; data: number[]; colour?: Colour; /** The time before, which only helps to compare. */ quiet?: boolean }

/** The top of an axis and how many steps it has, so that the steps are round numbers. */
export function axisOf(max: number, whole = true): { top: number; rows: number } {
  if (!(max > 0)) return { top: whole ? 4 : 1, rows: 4 };
  const size = 10 ** Math.floor(Math.log10(max / 3));
  const steps = [1, 2, 2.5, 5, 10, 20].map((x) => x * size).filter((x) => !whole || Number.isInteger(x));
  const step = steps.find((x) => max / x <= 5.0001) ?? 1;
  const rows = Math.max(1, Math.ceil(max / step - 0.0001));
  return { top: rows * step, rows };
}

/** The pointer over a chart. PanelUI's own tooltip only comes when somebody presses, which nobody does with a mouse. */
function usePointer(): [{ x: number; y: number } | null, ViewProps] {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const move = (e: PointerEvent) => setAt({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
  return [at, { onPointerMove: move, onPointerDown: move, onPointerLeave: () => setAt(null) }];
}

function Tip({ x, width, top = 0, title, children }: { x: number; width: number; top?: number; title: string; children: ReactNode }) {
  const right = x > width / 2;
  return (
    <View
      className="absolute min-w-36 gap-1 rounded-lg border border-border bg-popover px-3 py-2"
      style={{ top, pointerEvents: 'none', boxShadow: '0 4px 16px rgba(0,0,0,0.14)', ...(right ? { right: width - x + 12 } : { left: x + 12 }) }}
    >
      <Text size="xs" muted numberOfLines={1}>{title}</Text>
      {children}
    </View>
  );
}

function Swatch({ colour, quiet }: { colour: string; quiet?: boolean }) {
  return <View style={{ width: 10, height: quiet ? 2 : 3, borderRadius: 2, backgroundColor: colour }} />;
}

interface TimeChartProps {
  curves: Curve[];
  /** A wall time for each point. */
  times: number[];
  nameOf: (wall: number) => string;
  format?: (n: number) => string;
  /** False for money and parts, where the axis may have steps smaller than one. */
  whole?: boolean;
  height?: number;
  /** The last point is still going on, so it is lower than it will be. */
  open?: boolean;
  label: string;
}

export function TimeChart({ curves, times, nameOf, format = pretty, whole = true, height = 260, open, label }: TimeChartProps) {
  const ink = useInk();
  const palette = useCSSVariable([1, 2, 3, 4, 5].map((n) => `--color-chart-${n}`)) as (string | undefined)[];
  const [width, setWidth] = useState(0);
  const [at, pointer] = usePointer();
  const colourOf = (c: Curve, i: number) => (c.quiet ? ink['muted-foreground'] : palette[(c.colour ?? ((i % 5) + 1)) - 1] ?? ink.primary);

  const data = useMemo<AreaChartDatum[]>(
    () => times.map((t, i) => ({ t, ...Object.fromEntries(curves.map((c) => [c.key, c.data[i] ?? 0])) })), [times, curves]);
  const { top, rows } = useMemo(() => axisOf(Math.max(0, ...curves.flatMap((c) => c.data)), whole), [curves, whole]);
  const isLong = (times.at(-1) ?? 0) - (times[0] ?? 0) > 2 * DAY;
  const tick = (wall: number) => (isLong ? dayName(wall) : hourName(wall));

  const plot = { width: Math.max(0, width - PLOT.left - PLOT.right), height: height - PLOT.top - PLOT.bottom };
  const n = times.length;
  const point = at && n > 0 && plot.width > 0 ? Math.max(0, Math.min(n - 1, Math.round(((at.x - PLOT.left) / plot.width) * (n - 1)))) : null;
  const x = point === null ? 0 : PLOT.left + (n > 1 ? (plot.width * point) / (n - 1) : plot.width / 2);
  const marks = useMemo(() => (plot.width > 0 ? marksOf(times, Math.max(2, Math.min(8, Math.floor(plot.width / 76)))) : []), [times, plot.width]);
  const names = Object.fromEntries(curves.map((c) => [c.key, c.name]));
  const alone = curves.filter((c) => !c.quiet).length === 1;
  // The ones that are drawn last lie on top.
  const order = [...curves.keys()].sort((a, b) => Number(!!curves[b]!.quiet) - Number(!!curves[a]!.quiet));

  return (
    <View className="gap-2">
      {curves.length > 1 ? (
        <View className="flex-row flex-wrap gap-x-4 gap-y-1">
          {curves.map((c, i) => (
            <View key={c.key} className="flex-row items-center gap-1.5">
              <Swatch colour={colourOf(c, i)} quiet={c.quiet} />
              <Text size="sm" muted>{c.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <AreaChart data={data} xDataKey="t" aspectRatio={width / height} yDomain={[0, top]} animationDuration={500} accessibilityLabel={label}>
            <AreaChart.Grid rows={rows} color={ink.border} dashArray="" />
            {order.map((i) => {
              const c = curves[i]!;
              return <AreaChart.Area key={c.key} dataKey={c.key} color={colourOf(c, i)} fillOpacity={alone && !c.quiet ? 0.18 : 0} strokeWidth={c.quiet ? 1.5 : 2} />;
            })}
            <AreaChart.YAxis ticks={rows} format={whole ? short : format} />
            {WEB ? null : <AreaChart.Tooltip formatX={(d) => nameOf(Number(d.t))} formatValue={(v, key) => `${names[key] ?? ''} ${format(v)}`} />}
          </AreaChart>
        ) : null}
        {marks.map((i) => {
          const middle = PLOT.left + (n > 1 ? (plot.width * i) / (n - 1) : plot.width / 2);
          return (
            <Text key={i} size="xs" muted numberOfLines={1} className="absolute text-center" style={{ width: MARK, top: PLOT.top + plot.height + 6, left: Math.min(middle - MARK / 2, width - MARK) }}>
              {tick(times[i]!)}
            </Text>
          );
        })}
        {WEB ? <View className="absolute inset-0" {...pointer} /> : null}
        {point !== null ? (
          <>
            <View style={{ position: 'absolute', left: x, top: PLOT.top, width: 1, height: plot.height, backgroundColor: ink['muted-foreground'], opacity: 0.5, pointerEvents: 'none' }} />
            {order.map((i) => {
              const c = curves[i]!;
              const y = PLOT.top + plot.height * (1 - (c.data[point] ?? 0) / top);
              return <View key={c.key} style={{ position: 'absolute', left: x - 5, top: y - 5, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: ink.card, backgroundColor: colourOf(c, i), pointerEvents: 'none' }} />;
            })}
            <Tip x={x} width={width} title={nameOf(times[point]!) + (open && point === n - 1 ? `, ${t('so far')}` : '')}>
              {curves.map((c, i) => (
                <View key={c.key} className="flex-row items-center gap-2">
                  {curves.length > 1 ? <Swatch colour={colourOf(c, i)} quiet={c.quiet} /> : null}
                  <Text size="sm" weight="semibold" className="tabular-nums">{format(c.data[point] ?? 0)}</Text>
                  <Text size="sm" muted numberOfLines={1} className="max-w-44">{c.name}</Text>
                </View>
              ))}
            </Tip>
          </>
        ) : null}
      </View>
    </View>
  );
}

const WEEK = [m('Mon'), m('Tue'), m('Wed'), m('Thu'), m('Fri'), m('Sat'), m('Sun')];
const DAYS = [m('Monday'), m('Tuesday'), m('Wednesday'), m('Thursday'), m('Friday'), m('Saturday'), m('Sunday')];
const SIDE = 34;
const GAP = 2;

/** The hours of a week. `rows`: day of the week from 1 for Monday, hour, and how many. */
export function WeekChart({ rows, unit }: { rows: unknown[][]; unit: string }) {
  const [width, setWidth] = useState(0);
  const [at, pointer] = usePointer();
  const data = useMemo(() => {
    const counts = new Map(rows.map((r) => [`${Number(r[0]) - 1} ${Number(r[1])}`, Number(r[2])]));
    return Array.from({ length: 24 }, (_, hour) => ({ bin: hour, bins: WEEK.map((_, day) => ({ bin: day, count: counts.get(`${day} ${hour}`) ?? 0 })) }));
  }, [rows]);
  const size = Math.max((width - SIDE - 23 * GAP) / 24, 1);
  const hour = at ? Math.floor((at.x - SIDE) / (size + GAP)) : -1;
  const day = at ? Math.floor(at.y / (size + GAP)) : -1;
  const cell = hour >= 0 && hour < 24 && day >= 0 && day < 7 ? data[hour]!.bins[day]! : null;
  const nameOf = (d: number, h: number) => `${t(DAYS[d]!)}, ${String(h).padStart(2, '0')}:00`;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <HeatmapChart data={data} rows={7} layout="fill" gap={GAP} cornerRadius={3} color="--color-chart-1" animationDuration={400} accessibilityLabel={t('{unit} by hour and day of the week', { unit })}>
        <HeatmapChart.YAxis width={SIDE} labels={WEEK.map((d) => t(d))} />
        <HeatmapChart.Cells />
        <HeatmapChart.XAxis labels={Array.from({ length: 24 }, (_, h) => (h % 6 === 0 ? String(h).padStart(2, '0') : ''))} />
        {WEB ? null : <HeatmapChart.Tooltip formatLabel={(c) => `${nameOf(c.row, c.column)}  ${pretty(c.count)} ${unit}`} />}
        <HeatmapChart.Legend lessLabel={t('Less')} moreLabel={t('More')} />
      </HeatmapChart>
      {WEB ? <View className="absolute inset-x-0 top-0" style={{ height: 7 * (size + GAP) }} {...pointer} /> : null}
      {cell ? (
        <>
          <View style={{ position: 'absolute', left: SIDE + hour * (size + GAP) - 1, top: day * (size + GAP) - 1, width: size + 2, height: size + 2, borderRadius: 4, pointerEvents: 'none' }} className="border-2 border-foreground" />
          <Tip x={SIDE + hour * (size + GAP) + size / 2} width={width} top={Math.max(0, day * (size + GAP) - 24)} title={nameOf(day, hour)}>
            <Text size="sm" weight="semibold">{pretty(cell.count)} <Text size="sm" muted>{unit}</Text></Text>
          </Tip>
        </>
      ) : null}
    </View>
  );
}

/** A line without axes, for a row in a list. */
export function Spark({ data, width = 96, height = 28 }: { data: number[]; width?: number; height?: number }) {
  const rows = useMemo(() => data.map((v, i) => ({ i, v })), [data]);
  return (
    <View style={{ width, height, pointerEvents: 'none' }}>
      <AreaChart data={rows} xDataKey="i" aspectRatio={width / height} compact animationDuration={0} yDomain={[0, Math.max(1, ...data)]} accessible={false}>
        <AreaChart.Area dataKey="v" colorIndex={1} fillOpacity={0.15} strokeWidth={1.5} />
      </AreaChart>
    </View>
  );
}
