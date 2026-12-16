'use client';

/**
 * Gráficos dos relatórios ágeis do Jira. Um eixo só por gráfico, linhas de 2px, grade discreta e legenda sempre que
 * há mais de uma série. As cores são as oito da paleta categórica (claro e escuro), sempre na mesma ordem.
 */

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  comparisonRows, formatDay, formatDayTime, scopeUsesIssueCount, toDisplay, unitLabel,
  type ComparisonMeasure, type ControlChart, type CumulativeFlow, type ReportUnit, type ScopeReport, type SprintComparison, type SprintProgress, type Velocity,
} from '@/lib/jira-reports';
import { cn } from '@/lib/utils';

/** Paleta categórica: valores do tema claro e do escuro (os mesmos oito tons, ajustados para o fundo escuro). */
export const SERIES_VARS =
  '[--s1:#257de0] [--s2:#f47230] [--s3:#00b894] [--s4:#f2a600] [--s5:#ee7fac] [--s6:#008a17] [--s7:#6a4ce2] [--s8:#ec4647] ' +
  'dark:[--s1:#338ced] dark:[--s2:#e76624] dark:[--s3:#00a888] dark:[--s4:#d28e05] dark:[--s5:#e24d8b] dark:[--s6:#0aac23] dark:[--s7:#9887ef] dark:[--s8:#eb6263]';

const S = (n: number) => `var(--s${((n - 1) % 8) + 1})`;
const GRID = 'hsl(var(--border))';
const AXIS = 'hsl(var(--muted-foreground))';
const GUIDE = 'hsl(var(--muted-foreground))';

const TOOLTIP_STYLE = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '10px',
  fontSize: '12px',
  color: 'hsl(var(--card-foreground))',
} as const;
const TOOLTIP_ITEM = { color: 'hsl(var(--card-foreground))' } as const;
const LEGEND_STYLE = { fontSize: '12px', color: 'hsl(var(--foreground))' } as const;
const legendText = (value: string) => <span className="text-foreground">{value}</span>;

function Frame({ children, label, className }: { children: React.ReactElement; label: string; className?: string }) {
  return (
    <div role="img" aria-label={label} className={cn(SERIES_VARS, 'h-[260px] w-full', className)}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const axisProps = { stroke: AXIS, fontSize: 12, tickLine: false, axisLine: false } as const;
const suffix = (unit: ReportUnit) => (unit === 'seconds' ? 'h' : '');

const DAY_MS = 86_400_000;

/** Marcas do eixo do tempo: à meia-noite local, espaçadas para caberem no máximo ~7. */
export function dayTicks([from, to]: [number, number]): number[] {
  const step = Math.max(1, Math.ceil((to - from) / DAY_MS / 6));
  const first = new Date(from);
  first.setHours(0, 0, 0, 0);
  if (first.getTime() < from) first.setDate(first.getDate() + 1);
  const ticks: number[] = [];
  for (const d = first; d.getTime() <= to && ticks.length < 12; d.setDate(d.getDate() + step)) ticks.push(d.getTime());
  return ticks;
}

function timeAxis(domain: [number, number]) {
  return <XAxis dataKey="t" type="number" domain={domain} ticks={dayTicks(domain)} tickFormatter={formatDay} allowDataOverflow {...axisProps} />;
}

// ── Burndown ───────────────────────────────────────────────────────────────────────

export function BurndownChart({ data }: { data: SprintProgress }) {
  const end = Math.max(data.endTime, data.completeTime ?? 0, data.points[data.points.length - 1]?.t ?? 0);
  const rows = [
    ...data.points.map((p) => ({ t: p.t, restante: toDisplay(p.remaining, data.unit) as number | null, ideal: null as number | null })),
    ...data.guideline.map((g) => ({ t: g.t, restante: null as number | null, ideal: toDisplay(g.value, data.unit) as number | null })),
  ].sort((a, b) => a.t - b.t);
  return (
    <Frame label="Burndown da sprint: trabalho restante ao longo dos dias contra a linha ideal">
      <ComposedChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        {data.nonWorking.map((w) => (
          <ReferenceArea key={w.start} x1={w.start} x2={Math.min(w.end, end)} fill="hsl(var(--muted))" fillOpacity={0.6} strokeOpacity={0} ifOverflow="hidden" />
        ))}
        {timeAxis([data.startTime, end])}
        <YAxis unit={suffix(data.unit)} {...axisProps} />
        <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelFormatter={(t) => formatDayTime(Number(t))} formatter={(v: number, n: string) => [`${v}${suffix(data.unit)}`, n]} />
        <Legend verticalAlign="top" height={28} iconType="plainline" wrapperStyle={LEGEND_STYLE} formatter={legendText} />
        <Line name="Linha ideal" dataKey="ideal" type="linear" stroke={GUIDE} strokeWidth={1.5} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
        <Line name="Restante" dataKey="restante" type="stepAfter" stroke={S(1)} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
      </ComposedChart>
    </Frame>
  );
}

// ── Burnup e relatórios de escopo (épico, versão) ────────────────────────────────────

function ScopeLines({ rows, domain, unitSuffix, label, deadline }: {
  rows: { t: number; escopo: number; concluido: number }[];
  domain: [number, number];
  unitSuffix: string;
  label: string;
  deadline?: number;
}) {
  return (
    <Frame label={label}>
      <ComposedChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        {timeAxis(domain)}
        <YAxis unit={unitSuffix} allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelFormatter={(t) => formatDayTime(Number(t))} formatter={(v: number, n: string) => [`${v}${unitSuffix}`, n]} />
        <Legend verticalAlign="top" height={28} iconType="plainline" wrapperStyle={LEGEND_STYLE} formatter={legendText} />
        {deadline && deadline <= domain[1] && <ReferenceLine x={deadline} stroke={GUIDE} strokeDasharray="5 4" label={{ value: 'Entrega', position: 'insideTopRight', fill: AXIS, fontSize: 12 }} />}
        <Line name="Escopo" dataKey="escopo" type="stepAfter" stroke={S(3)} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line name="Concluído" dataKey="concluido" type="stepAfter" stroke={S(2)} strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </Frame>
  );
}

export function BurnupChart({ data }: { data: SprintProgress }) {
  const end = Math.max(data.endTime, data.completeTime ?? 0, data.points[data.points.length - 1]?.t ?? 0);
  const rows = data.points.map((p) => ({ t: p.t, escopo: toDisplay(p.scope, data.unit), concluido: toDisplay(p.completed, data.unit) }));
  return <ScopeLines rows={rows} domain={[data.startTime, end]} unitSuffix={suffix(data.unit)} label="Burnup da sprint: escopo total e trabalho concluído ao longo dos dias" />;
}

export function ScopeProgressChart({ data, deadline }: { data: ScopeReport; deadline?: number }) {
  const byCount = scopeUsesIssueCount(data);
  const rows = data.points.map((p) => ({
    t: p.t,
    escopo: byCount ? p.issues : toDisplay(p.scope, data.unit),
    concluido: byCount ? p.issuesDone : toDisplay(p.completed, data.unit),
  }));
  const first = rows[0]?.t ?? data.now;
  return (
    <ScopeLines
      rows={rows}
      domain={[first, Math.max(data.now, first + 1)]}
      unitSuffix={byCount ? '' : suffix(data.unit)}
      deadline={deadline}
      label={`Escopo e concluído de ${data.name} ao longo do tempo, em ${byCount ? 'itens' : unitLabel(data.unit)}`}
    />
  );
}

/** Burndown de épico e de versão: por sprint, o que foi concluído e o que restou no fim dela. */
export function SprintBarsChart({ data }: { data: ScopeReport }) {
  const byCount = scopeUsesIssueCount(data);
  const rows = data.sprints.map((s) => ({
    name: s.name,
    concluido: byCount ? s.issuesDone : toDisplay(s.completed, data.unit),
    restante: byCount ? Math.max(0, s.issuesOpenStart + s.issuesAdded - s.issuesDone) : toDisplay(s.remainingEnd, data.unit),
  }));
  const u = byCount ? '' : suffix(data.unit);
  return (
    <Frame label={`Por sprint: quanto de ${data.name} foi concluído e quanto restou`}>
      <BarChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tickFormatter={shortSprint} interval="preserveStartEnd" minTickGap={12} {...axisProps} />
        <YAxis unit={u} allowDecimals={false} {...axisProps} />
        <Tooltip cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.5 }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} formatter={(v: number, n: string) => [`${v}${u}`, n]} />
        <Legend verticalAlign="top" height={28} iconType="square" iconSize={10} wrapperStyle={LEGEND_STYLE} formatter={legendText} />
        <Bar name="Restante no fim" dataKey="restante" stackId="a" fill={S(1)} stroke="hsl(var(--card))" strokeWidth={2} maxBarSize={36} isAnimationActive={false} />
        <Bar name="Concluído na sprint" dataKey="concluido" stackId="a" fill={S(2)} stroke="hsl(var(--card))" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
      </BarChart>
    </Frame>
  );
}

/** Nome de sprint costuma repetir o projeto; no eixo fica só o fim ("2026.12/2"). */
function shortSprint(name: string): string {
  const parts = String(name).trim().split(/\s+/);
  const last = parts[parts.length - 1] || name;
  return last.length > 14 ? `${last.slice(0, 13)}…` : last;
}

// ── Velocidade ─────────────────────────────────────────────────────────────────────

export function VelocityChart({ data }: { data: Velocity }) {
  const rows = data.sprints.map((s) => ({ name: s.name, comprometido: toDisplay(s.estimated, data.unit), concluido: toDisplay(s.completed, data.unit) }));
  const u = suffix(data.unit);
  return (
    <Frame label="Velocidade: comprometido e concluído em cada uma das últimas sprints">
      <BarChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }} barGap={2} barCategoryGap="24%">
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tickFormatter={shortSprint} interval="preserveStartEnd" minTickGap={12} {...axisProps} />
        <YAxis unit={u} {...axisProps} />
        <Tooltip cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.5 }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} formatter={(v: number, n: string) => [`${v}${u}`, n]} />
        <Legend verticalAlign="top" height={28} iconType="square" iconSize={10} wrapperStyle={LEGEND_STYLE} formatter={legendText} />
        <ReferenceLine y={toDisplay(data.averageCompleted, data.unit)} stroke={GUIDE} strokeDasharray="5 4" />
        <Bar name="Comprometido" dataKey="comprometido" fill={S(1)} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar name="Concluído" dataKey="concluido" fill={S(2)} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </Frame>
  );
}

// ── Fluxo cumulativo ───────────────────────────────────────────────────────────────

export function CumulativeFlowChart({ data }: { data: CumulativeFlow }) {
  const rows = data.days.map((d) => {
    const row: Record<string, number> = { t: d.t };
    d.counts.forEach((c, i) => { row[`c${i}`] = c; });
    return row;
  });
  // A última coluna (concluído) fica na base da pilha, como no Jira; a cor acompanha a coluna, não a posição.
  const order = data.columns.map((_, i) => i).reverse();
  const first = rows[0]?.t ?? 0;
  const last = rows[rows.length - 1]?.t ?? 1;
  return (
    <Frame label="Fluxo cumulativo: quantidade de itens em cada coluna do quadro, dia a dia" className="h-[320px]">
      <AreaChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        {timeAxis([first, last])}
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelFormatter={(t) => formatDay(Number(t))} itemSorter={(i) => -order.indexOf(Number(String(i.dataKey).slice(1)))} />
        <Legend
          verticalAlign="top"
          height={44}
          iconSize={10}
          wrapperStyle={LEGEND_STYLE}
          formatter={legendText}
          payload={data.columns.map((name, i) => ({ id: `c${i}`, value: name, type: 'square' as const, color: S(i + 1) }))}
        />
        {order.map((i) => (
          <Area key={i} name={data.columns[i]} dataKey={`c${i}`} stackId="cfd" type="stepAfter" stroke="hsl(var(--card))" strokeWidth={1} fill={S(i + 1)} fillOpacity={0.9} isAnimationActive={false} />
        ))}
      </AreaChart>
    </Frame>
  );
}

// ── Gráfico de controle ────────────────────────────────────────────────────────────

export function ControlScatterChart({ data }: { data: ControlChart }) {
  const rows = data.points.map((p) => ({ t: p.doneAt, dias: p.cycleDays, key: p.key, summary: p.summary }));
  const first = rows[0]?.t ?? 0;
  const last = rows[rows.length - 1]?.t ?? 1;
  return (
    <Frame label="Gráfico de controle: tempo de ciclo, em dias, de cada item concluído">
      <ScatterChart margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        {timeAxis([first, Math.max(last, first + 1)])}
        <YAxis dataKey="dias" type="number" unit="d" {...axisProps} />
        <Tooltip
          cursor={{ strokeDasharray: '3 3' }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
            if (!p) return null;
            return (
              <div style={TOOLTIP_STYLE} className="max-w-[260px] px-3 py-2">
                <p className="font-semibold">{p.key} · {p.dias} dias</p>
                <p className="text-muted-foreground">{p.summary}</p>
                <p className="text-muted-foreground">concluído em {formatDay(p.t)}</p>
              </div>
            );
          }}
        />
        <ReferenceLine y={data.averageDays} stroke={GUIDE} strokeDasharray="5 4" />
        <Scatter data={rows} fill={S(1)} fillOpacity={0.75} stroke="hsl(var(--card))" strokeWidth={1} isAnimationActive={false} />
      </ScatterChart>
    </Frame>
  );
}

// ── Comparação de sprints ──────────────────────────────────────────────────────────

export function SprintComparisonChart({ data, measure }: { data: SprintComparison; measure: ComparisonMeasure }) {
  const rows = comparisonRows(data, measure);
  const u = measure === 'items' ? '' : suffix(data.unit);
  return (
    <Frame label={`Comparação das últimas sprints: combinado, o que entrou, concluído e o que ficou, em ${measure === 'items' ? 'itens' : unitLabel(data.unit)}`}>
      <BarChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tickFormatter={shortSprint} interval="preserveStartEnd" minTickGap={12} {...axisProps} />
        <YAxis unit={u} allowDecimals={false} {...axisProps} />
        <Tooltip cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.5 }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} formatter={(v: number, n: string) => [`${v}${u}`, n]} />
        <Legend verticalAlign="top" height={28} iconType="square" iconSize={10} wrapperStyle={LEGEND_STYLE} formatter={legendText} />
        <Bar name="Combinado" dataKey="combinado" fill={S(1)} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
        <Bar name="Entrou depois" dataKey="entrou" fill={S(3)} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
        <Bar name="Concluído" dataKey="concluido" fill={S(2)} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
        <Bar name="Ficou" dataKey="ficou" fill={GUIDE} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
      </BarChart>
    </Frame>
  );
}
