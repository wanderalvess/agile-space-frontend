'use client';

import Link from 'next/link';
import { Clock } from 'lucide-react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { PAGE_CARD } from '@/components/page';
import { hubHref } from '@/lib/squad-hub';
import type { CockpitData } from '@/lib/squad-cockpit';
import { SprintCriteria, SprintVerdict } from './SprintCockpit';
import { daysLeftLabel, percentOf, sprintDays } from '@/lib/squad-metrics';
import type { SprintStats } from '@/lib/squad-summary';
import type { SquadMetricsRollup } from '@/lib/types';
import { cn } from '@/lib/utils';

export function timeAgo(iso?: string): string {
  if (!iso) return '';
  try {
    return formatDistanceToNow(parseISO(iso), { addSuffix: true, locale: ptBR });
  } catch {
    return '';
  }
}

/** `marker`: onde o trabalho deveria estar pelo tempo que já passou (traço sobre a barra). */
function Bar({ label, pct, tone, marker }: { label: string; pct: number; tone: string; marker?: number }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px] text-muted-foreground">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="relative h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className={cn('h-full rounded-full transition-[width] motion-reduce:transition-none', tone)} style={{ width: `${pct}%` }} />
        {marker !== undefined && (
          <span
            title={`Onde deveria estar: ${marker}%`}
            className="absolute inset-y-0 w-0.5 bg-foreground"
            style={{ left: `calc(${marker}% - 1px)` }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

/** Cartão Sprint do Resumo: quanto falta, quanto já foi entregue e o que pede atenção, tudo do que o Jira sincronizou. */
export function SprintCard({
  sprintName,
  rollup,
  stats,
  lastSync,
  cockpit,
  jiraDomain,
  projectKey,
  staleServer,
}: {
  /**
   * Parados pela regra do servidor (o que a liderança vê em "O que está fora do normal"), com link para a lista.
   * Sem ele (quem não lidera), vale o número do Jira sincronizado, sem link: a lista é da liderança.
   */
  staleServer?: number | null;
  sprintName: string;
  rollup: SquadMetricsRollup | null;
  stats: SprintStats;
  lastSync: string;
  /** Veredito, ações e critérios do servidor. Sem ele (carregando ou fora do ar) o cartão é o de sempre. */
  cockpit?: CockpitData | null;
  /** Endereço do Jira: com ele, os números de issue do veredito viram link. */
  jiraDomain?: string | null;
  /** Chave do projeto no Jira: só ela vira link. */
  projectKey?: string | null;
}) {
  // Dias úteis do servidor, com os feriados da squad (a mesma conta do cabeçalho e da página inicial).
  const time = sprintDays(rollup);
  const loggedH = Math.round((rollup?.loggedTotalSec ?? 0) / 3600);
  const estimateH = Math.round((rollup?.estimateTotalSec ?? 0) / 3600);
  const workPct = percentOf(stats.done, stats.total);
  const title = time ? daysLeftLabel(time.remaining, time.total) : `${stats.total} itens na sprint`;

  // Com o veredito, as barras ocupam a coluna da esquerda (que ficava vazia ao lado das ações); sem ele, ficam em duas colunas.
  const progress = (
    <>
      <div className={cn('grid gap-4', !cockpit && 'md:grid-cols-2')}>
        <Bar label="Itens concluídos" pct={workPct ?? 0} tone="bg-emerald-500" marker={time?.pct} />
        {time && <Bar label="Tempo decorrido" pct={time.pct} tone="bg-primary" />}
      </div>
      {time && time.remaining > 0 && workPct !== null && (
        <p className="mt-3 text-[13px] text-muted-foreground">
          <span className="font-semibold text-foreground">Deveria estar em {time.pct}%.</span>{' '}
          {workPct + 5 < time.pct
            ? 'Os itens concluídos estão abaixo do tempo que já passou. Vale olhar o que está atrasado ou parado.'
            : 'Os itens concluídos acompanham o tempo da sprint.'}
        </p>
      )}
    </>
  );

  return (
    <section className={cn(PAGE_CARD, 'p-5 sm:p-6')} aria-label="Sprint">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-muted-foreground">{sprintName}</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{title}</h2>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold leading-none tabular-nums text-emerald-700 dark:text-emerald-400">{stats.pct}%</div>
          <div className="mt-1 text-[13px] text-muted-foreground">
            {stats.done} de {stats.total} itens concluídos
          </div>
        </div>
      </div>

      {cockpit ? <SprintVerdict cockpit={cockpit} jiraDomain={jiraDomain} projectKey={projectKey}>{progress}</SprintVerdict> : <div className="mt-5">{progress}</div>}

      {cockpit && <SprintCriteria cockpit={cockpit} />}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-muted-foreground">
        <span>{stats.inProgress} em andamento</span>
        <span>{stats.todo} a fazer</span>
        {staleServer !== null && staleServer !== undefined ? (
          staleServer > 0 && (
            <Link
              href={hubHref('metricas', { question: 'discrepancias', tipo: 'PARADO_ALEM_DO_NORMAL' })}
              className="font-semibold text-amber-700 hover:underline dark:text-amber-400"
            >
              {staleServer} {staleServer === 1 ? 'parado' : 'parados'} além do normal
            </Link>
          )
        ) : (
          !!rollup?.staleIssues && (
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              {rollup.staleIssues} sem mudança há mais de 3 dias
            </span>
          )
        )}
        {!!rollup?.overdueIssues && (
          <Link href={hubHref('cronograma')} className="font-semibold text-rose-700 hover:underline dark:text-rose-400">
            {rollup.overdueIssues} {rollup.overdueIssues === 1 ? 'atrasado' : 'atrasados'}
          </Link>
        )}
        {loggedH > 0 && (
          <span>{estimateH > 0 ? `${loggedH} h registradas de ${estimateH} h estimadas` : `${loggedH} h registradas`}</span>
        )}
        {!!lastSync && (
          <span className="inline-flex items-center gap-1.5 sm:ml-auto">
            <Clock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> sincronizado {timeAgo(lastSync)}
          </span>
        )}
      </div>
    </section>
  );
}
