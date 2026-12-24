'use client';

import { useState } from 'react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatScore, type DimensionStat } from '@/lib/health-check-rules';
import { cn } from '@/lib/utils';

export interface RadarPrevious {
  /** Nome do radar anterior (legenda e texto para leitor de tela). */
  label: string;
  /** Nota (0 a 10) por chave de dimensão. */
  scores: ReadonlyMap<string, number>;
}

interface HealthCheckRadarChartProps {
  stats: readonly DimensionStat[];
  /** Radar anterior, sobreposto tracejado. */
  previous?: RadarPrevious;
  /** Nome do radar atual para a legenda. */
  currentLabel?: string;
  height?: number;
  className?: string;
}

const MAX_LABEL = 22;
/** Abaixo desta largura o rótulo quebra em duas linhas e o desenho encolhe, senão os nomes laterais saem da tela. */
const NARROW_WIDTH = 420;
const NARROW_LINE = 13;

/** Rótulo em até duas linhas curtas, quebrando entre palavras ("Qualidade do" / "Código"). */
export function labelLines(title: string, max = NARROW_LINE): string[] {
  const lines: string[] = [];
  for (const word of title.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const cut = (s: string, force = false) => (force || s.length > max + 1 ? `${s.slice(0, max - 1).trimEnd()}…` : s);
  return lines.length > 2 ? [cut(lines[0]), cut(lines[1], true)] : lines.map((l) => cut(l));
}

interface NarrowTickProps {
  x?: number;
  y?: number;
  cy?: number;
  textAnchor?: 'start' | 'middle' | 'end' | 'inherit';
  payload?: { index: number };
  titles: readonly string[];
}

function NarrowTick({ x = 0, y = 0, cy = 0, textAnchor, payload, titles }: NarrowTickProps) {
  const lines = labelLines(titles[payload?.index ?? 0] ?? '');
  // Rótulo de cima cresce para cima; os demais, para baixo: assim nenhum invade o desenho.
  const first = y < cy - 40 ? y - (lines.length - 1) * 12 - 4 : y;
  return (
    <text x={x} y={first} textAnchor={textAnchor} fontSize={11} fill="hsl(var(--foreground))">
      {lines.map((line, i) => <tspan key={i} x={x} dy={i === 0 ? '0.35em' : 12}>{line}</tspan>)}
    </text>
  );
}

/** Rótulo do eixo: curto para caber ao redor do gráfico (o nome inteiro está no tooltip e na lista para leitor de tela). */
function shortLabel(title: string): string {
  return title.length > MAX_LABEL ? `${title.slice(0, MAX_LABEL - 1).trimEnd()}…` : title;
}

/**
 * Gráfico radar do resultado: uma ponta por dimensão, régua de 0 a 10 igual nas três escalas e texto de 12 px.
 * Com `previous`, sobrepõe o radar anterior da squad. Sem respostas numa dimensão, a ponta fica em 0.
 */
export function HealthCheckRadarChart({ stats, previous, currentLabel = 'Este radar', height = 380, className }: HealthCheckRadarChartProps) {
  const [narrow, setNarrow] = useState(false);
  if (stats.length < 3) {
    return (
      <p className="m-0 rounded-xl border border-dashed border-border px-5 py-9 text-center text-sm text-muted-foreground">
        O gráfico radar precisa de 3 ou mais dimensões. Veja as notas na aba Frequência de respostas.
      </p>
    );
  }
  const data = stats.map((s) => ({
    subject: shortLabel(s.title),
    full: s.title,
    score: s.score === null ? 0 : Number(s.score.toFixed(1)),
    previous: previous?.scores.get(s.key),
  }));
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        role="img"
        aria-label={`Gráfico radar da nota de clima por dimensão, de 0 a 10: ${stats.map((s) => `${s.title} ${formatScore(s.score)}`).join(', ')}`}
        className="mx-auto w-full max-w-[560px] [&_.recharts-surface]:overflow-visible [--health-accent:hsl(var(--primary))] [.theme-azul:not(.dark)_&]:[--health-accent:hsl(var(--foreground))]"
        style={{ height: narrow ? Math.min(height, 270) : height }}
      >
        <ResponsiveContainer width="100%" height="100%" onResize={(width) => setNarrow(width > 0 && width < NARROW_WIDTH)}>
          <RadarChart data={data} cx="50%" cy="50%" outerRadius={narrow ? '52%' : '64%'}>
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis dataKey="subject" tick={narrow ? <NarrowTick titles={stats.map((s) => s.title)} /> : { fontSize: 12, fill: 'hsl(var(--foreground))' }} />
            <PolarRadiusAxis angle={90 - 180 / stats.length} domain={[0, 10]} tickCount={3} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} />
            {previous && (
              <Radar name={previous.label} dataKey="previous" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="5 4" fill="hsl(var(--muted-foreground))" fillOpacity={0.12} isAnimationActive={false} />
            )}
            <Radar name={currentLabel} dataKey="score" stroke="var(--health-accent)" strokeWidth={2} fill="var(--health-accent)" fillOpacity={0.25} dot={{ r: 3, fill: 'var(--health-accent)' }} isAnimationActive={false} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as { full: string; score: number; previous?: number };
                return (
                  <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="m-0 font-bold">{row.full}</p>
                    <p className="m-0 tabular-nums">{currentLabel}: {formatScore(row.score)}</p>
                    {previous && row.previous !== undefined && <p className="m-0 tabular-nums text-muted-foreground">{previous.label}: {formatScore(row.previous)}</p>}
                  </div>
                );
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      {previous && (
        <p className="m-0 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 bg-primary [.theme-azul:not(.dark)_&]:bg-foreground" /> {currentLabel}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0 w-5 border-t-2 border-dashed border-muted-foreground" /> {previous.label}</span>
        </p>
      )}
      <ul className="sr-only">
        {stats.map((s) => <li key={s.key}>{s.title}: {formatScore(s.score)} de 10</li>)}
      </ul>
    </div>
  );
}
