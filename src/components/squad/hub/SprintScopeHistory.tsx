'use client';

/**
 * "O escopo muda depois que a sprint começa?": uma linha por sprint com foto do início, comparando com a do fim.
 * Dá o número para a conversa de planejamento: quanto entra, sai e muda de estimativa, em vez da sensação.
 * Qualquer pessoa da squad vê.
 */

import { sprintPhotoApi } from '@/app/squad/fotos-api';
import { PAGE_CARD } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import { hoursLabel, percentLabel, scopeReading, signedHours, type SprintChange } from '@/lib/sprint-photo';
import { cn } from '@/lib/utils';

const END_LABEL: Record<string, string> = { FIM: 'foto do fim', AGORA: 'agora' };

/** Corpo puro, para testar sem rede. */
export function SprintScopeHistoryBody({ rows }: { rows: SprintChange[] }) {
  const comparable = rows.filter((r) => r.endKind !== null);
  return (
    <div className="flex flex-col gap-4">
      <p className="break-words text-sm text-foreground">{scopeReading(comparable)}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Quanto o escopo mexeu em cada sprint depois do início</caption>
            <thead>
              <tr className="border-b border-border text-[13px] text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold">Sprint</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">No início</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Entraram</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Saíram</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Estimativa mudou</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Total de horas</th>
                <th scope="col" className="py-2 text-right font-semibold">Escopo mexeu</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sprintId} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-2 pr-3 font-medium text-foreground">
                    {r.sprintName ?? `Sprint ${r.sprintId}`}
                    {r.endKind && <span className="block text-xs font-normal text-muted-foreground">comparada com {END_LABEL[r.endKind]}</span>}
                  </th>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {r.startCount} · {hoursLabel(r.startSec)}
                  </td>
                  {r.endKind ? (
                    <>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.addedCount} · {signedHours(r.addedSec)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.removedCount} · {signedHours(-r.removedSec)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.changedCount} · {hoursLabel(r.changedAbsSec)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{percentLabel(r.growthPct, true)}</td>
                      <td className={cn('py-2 text-right font-semibold tabular-nums', (r.churnPct ?? 0) >= 30 && 'text-amber-700 dark:text-amber-400')}>
                        {percentLabel(r.churnPct)}
                      </td>
                    </>
                  ) : (
                    <td colSpan={5} className="py-2 text-right text-xs text-muted-foreground">sem foto do fim, não dá para comparar</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        &quot;Escopo mexeu&quot; soma o que entrou, o que saiu e quanto as estimativas mudaram, sobre as horas do início. &quot;Total de horas&quot; é a
        diferença entre o início e o fim. Só entram sprints com foto do início, que começam a existir a partir da primeira sprint capturada.
      </p>
    </div>
  );
}

export function SprintScopeHistory({ squadId }: { squadId: string }) {
  const state = useJiraReport<SprintChange[]>(squadId ? `${squadId}|foto|historico` : null, () => sprintPhotoApi.history(squadId));
  return (
    <section aria-label="Quanto o escopo muda depois do início" className={cn(PAGE_CARD, 'p-5')}>
      <h2 className="mb-3 text-xl font-bold text-foreground">O escopo muda depois que a sprint começa?</h2>
      {state.loading && !state.data ? (
        <div aria-busy="true" aria-label="Carregando o histórico das sprints" className="h-24 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      ) : state.error ? (
        <p role="alert" className="text-sm text-muted-foreground">{state.error}</p>
      ) : (
        <SprintScopeHistoryBody rows={state.data ?? []} />
      )}
    </section>
  );
}
