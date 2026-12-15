'use client';

import { useCallback, useState } from 'react';
import { AlertCircle, ExternalLink, Info } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DayMark, SquadHours } from './api';
import { ChatSettings } from './ChatSettings';
import { DesigneesSettings } from './DesigneesSettings';
import { SendNowBand, SendNowButton, useSendNow } from './SendNow';
import { PersonDialog } from './PersonDialog';
import { ProgressBlock, TrendBlock } from './SquadInsights';
import type { AvisosState } from './useAvisos';
import type { DesigneesState } from './useDesignees';
import type { SquadChat } from './useSquadChat';
import { cellLabel, dayLabel, formatHours, habitText, markText, riskText, statusNote, timeLabel, typeMixText, zeroOnLastDay } from './hours-model';

interface Props {
  squad: SquadHours;
  days: string[];
  opening: boolean;
  onOpenSquad: (squadId: string) => void;
  onRetry: () => void;
  /** Webhook do Google Chat das squads lideradas; `undefined` = painel do Chat fica de fora. */
  chat?: SquadChat;
  /** Avisos das squads lideradas; `undefined` ou squad que a pessoa não lidera = sem o botão "Enviar status agora". */
  avisos?: AvisosState;
  /** Quem a liderança liberou, por squad liderada; `undefined` ou squad que a pessoa não lidera = sem o painel "Quem mais vê esta tela". */
  designees?: DesigneesState;
  /** A pessoa vê esta squad porque a liderança a liberou (só para ver): quem liberou, ou `null` se não sabe. `undefined` = não é o caso. */
  viewerOf?: { grantedByName: string | null };
}

/** O 0h aparece em laranja e escrito, para não depender só da cor. */
function Cell({ day, hours, capacity, mark }: { day: string; hours: number | null; capacity: number | null; mark: DayMark | null }) {
  const label = cellLabel(day, hours, capacity, mark);
  if (hours === null) {
    return (
      <span title={label} aria-label={label} className="inline-block min-w-[3.25rem] rounded-lg px-2 py-1.5 text-muted-foreground">
        —
      </span>
    );
  }
  if (hours === 0 && mark) {
    // Feriado ou ausência: não é falta de lançamento, então fica sem o laranja do 0h.
    return (
      <span title={`${markText(mark)}. Sem expectativa de lançamento.`} aria-label={label} className="inline-block min-w-[3.25rem] rounded-lg border border-border bg-muted/50 px-2 py-1.5 text-xs font-medium text-muted-foreground">
        {mark.kind === 'HOLIDAY' ? 'Feriado' : 'Ausente'}
      </span>
    );
  }
  if (hours === 0) {
    return (
      <span
        title={label}
        aria-label={label}
        className="inline-block min-w-[3.25rem] rounded-lg border border-amber-500/50 bg-amber-500/15 px-2 py-1.5 font-bold text-amber-800 dark:text-amber-300"
      >
        0h
      </span>
    );
  }
  return (
    <span title={label} aria-label={label} className="inline-block min-w-[3.25rem] rounded-lg bg-primary/10 px-2 py-1.5 font-medium text-foreground">
      {formatHours(hours)}
    </span>
  );
}

/** Uma squad: quem lançou o quê em cada dia útil, em ordem alfabética (sem ranking). */
export function SquadHoursCard({ squad, days, opening, onOpenSquad, onRetry, chat, avisos, designees, viewerOf }: Props) {
  const note = statusNote(squad.status, squad.message, timeLabel(squad.asOf));
  const zeros = zeroOnLastDay(days, squad);
  const lastDay = days.length ? dayLabel(days[days.length - 1]) : '';
  const hasCapacity = squad.people.some((p) => p.capacityHoursPerDay !== null);
  const holidayByDay = new Map((squad.holidays ?? []).map((h) => [h.day, h.label]));
  const [detailId, setDetailId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const roles = Array.from(new Set(squad.people.map((p) => p.role).filter((r): r is string => !!r))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const activeRole = roleFilter && roles.includes(roleFilter) ? roleFilter : null;
  const visiblePeople = activeRole ? squad.people.filter((p) => p.role === activeRole) : squad.people;
  const detail = squad.people.find((p) => p.accountId === detailId) ?? null;
  const sendSquadId = squad.squadId;
  const sendFn = avisos?.sendNow;
  const send = useSendNow(useCallback(() => (sendFn ? sendFn(sendSquadId) : Promise.reject(new Error('Indisponível.'))), [sendFn, sendSquadId]), onRetry);
  const canSend = !!avisos?.byId[squad.squadId];

  return (
    <section className={cn(PAGE_CARD, 'overflow-hidden')} aria-labelledby={`sq-${squad.squadId}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={`sq-${squad.squadId}`} className="truncate text-lg font-bold text-foreground">
            {squad.name || squad.squadId}
          </h2>
          <span className="text-[13px] text-muted-foreground">
            {squad.people.length} {squad.people.length === 1 ? 'pessoa' : 'pessoas'}
            {squad.asOf && timeLabel(squad.asOf) ? ` · lido do Jira às ${timeLabel(squad.asOf)}` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {zeros > 0 && (
            <span className="rounded-full border border-amber-500/50 bg-amber-500/15 px-3 py-1 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
              {zeros} {zeros === 1 ? 'pessoa' : 'pessoas'} com 0h em {lastDay}
            </span>
          )}
          {!viewerOf && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => onOpenSquad(squad.squadId)} disabled={opening}>
              <ExternalLink className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Abrir painel da squad
            </Button>
          )}
          {canSend && <SendNowButton state={send} />}
        </div>
      </div>

      {viewerOf && (
        <p role="note" className="flex items-center gap-2 border-b border-border bg-muted/40 px-5 py-3 text-[13px] text-muted-foreground">
          <Info className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>
            Você vê esta squad porque {viewerOf.grantedByName ? `${viewerOf.grantedByName}, da liderança, liberou` : 'a liderança liberou'} o acesso. É só para ver as horas.
          </span>
        </p>
      )}

      {canSend && <SendNowBand state={send} squadName={squad.name || squad.squadId} chatOn={!!chat?.byId[squad.squadId]?.configured} />}

      {note && (
        <div
          role={note.tone === 'warning' ? 'alert' : 'status'}
          className={cn(
            'flex flex-wrap items-center gap-3 border-b border-border px-5 py-3 text-sm',
            note.tone === 'warning' ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200' : 'bg-muted/50 text-muted-foreground',
          )}
        >
          {note.tone === 'warning' ? <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" /> : <Info className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />}
          <span className="min-w-0 flex-1">{note.text}</span>
          {note.retry && (
            <Button variant="outline" size="sm" className="min-h-11" onClick={onRetry}>
              Tentar de novo
            </Button>
          )}
        </div>
      )}

      {roles.length > 1 && (
        <div role="group" aria-label="Filtrar por papel" className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
          <span className="text-xs font-semibold text-muted-foreground">Papel</span>
          {[null, ...roles].map((r) => (
            <button
              key={r ?? 'todos'}
              type="button"
              aria-pressed={activeRole === r}
              onClick={() => setRoleFilter(r)}
              className={cn(
                'h-7 rounded-full border px-3 text-xs font-medium transition-colors',
                activeRole === r ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground hover:bg-muted',
              )}
            >
              {r ?? 'Todos'}
            </button>
          ))}
        </div>
      )}

      {squad.people.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Nenhuma pessoa no time desta squad ainda. Cadastre as pessoas em Time da squad.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">Horas lançadas no Jira por pessoa e por dia útil, em ordem alfabética</caption>
            <thead>
              <tr className="text-center text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-3 text-left font-semibold">Pessoa</th>
                {days.map((d) => (
                  <th key={d} scope="col" className="px-1.5 py-3 font-semibold">
                    {dayLabel(d)}
                    {holidayByDay.has(d) && <span className="block text-[11px] font-normal">feriado</span>}
                  </th>
                ))}
                <th scope="col" className="px-1.5 py-3 font-semibold">Período</th>
                {hasCapacity && <th scope="col" className="px-1.5 py-3 font-semibold">Capacidade</th>}
                <th scope="col" className="py-3 pl-3 text-left font-semibold">Hábito</th>
                <th scope="col" className="py-3 pl-3 pr-5 text-right font-semibold"><span className="sr-only">Detalhes</span></th>
              </tr>
            </thead>
            <tbody>
              {visiblePeople.map((p) => (
                <tr key={p.accountId} className="border-t border-border">
                  <th scope="row" className="px-5 py-2.5 text-left font-semibold text-foreground">{p.name}</th>
                  {days.map((d, i) => (
                    <td key={d} className="px-1.5 py-2 text-center tabular-nums">
                      <Cell day={d} hours={p.hours[i] ?? null} capacity={p.capacityHoursPerDay} mark={p.marks?.[i] ?? null} />
                    </td>
                  ))}
                  <td className="px-1.5 py-2 text-center font-bold tabular-nums">{p.hours.every((h) => h === null) ? '—' : formatHours(p.total)}</td>
                  {hasCapacity && (
                    <td className="px-1.5 py-2 text-center text-muted-foreground tabular-nums">
                      {p.capacityHoursPerDay ? `${formatHours(p.capacityHoursPerDay)}/dia` : '—'}
                    </td>
                  )}
                  <td className="py-2 pl-3 text-[13px] text-muted-foreground">{habitText(p)}</td>
                  <td className="py-1 pl-3 pr-5 text-right">
                    <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setDetailId(p.accountId)} aria-label={`Detalhes e resumo para 1:1 de ${p.name}`}>
                      Detalhes
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {squad.byType.length > 0 && (
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted-foreground">
          <span className="font-semibold text-foreground">Onde as horas foram na squad: </span>
          {typeMixText(squad.byType, 4)}.
        </p>
      )}

      {(squad.trend || squad.progress) && (
        <div className="grid gap-5 border-t border-border px-5 py-4 md:grid-cols-2">
          {squad.trend && <TrendBlock trend={squad.trend} />}
          {squad.progress && <ProgressBlock progress={squad.progress} sprintName={squad.sprint?.name ?? null} />}
        </div>
      )}

      {squad.risks.length > 0 && (
        <div className="border-t border-border px-5 py-3 text-[13px]">
          <p className="font-semibold text-foreground">
            Entregas da sprint que dependem de uma pessoa só{squad.sprint?.name ? ` (${squad.sprint.name})` : ''}
          </p>
          <p className="mb-1 text-muted-foreground">Um aviso para pensar em apoio, não uma avaliação de quem está com a entrega.</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {squad.risks.map((r) => (
              <li key={r.parentKey}>{riskText(r)}</li>
            ))}
          </ul>
        </div>
      )}

      {chat?.byId[squad.squadId] && <ChatSettings squadId={squad.squadId} status={chat.byId[squad.squadId]} chat={chat} />}
      {designees?.byId[squad.squadId] && <DesigneesSettings squad={designees.byId[squad.squadId]} state={designees} />}

      <PersonDialog squad={squad} person={detail} days={days} onClose={() => setDetailId(null)} />

      {squad.outsiders && squad.outsiders.people.length > 0 && (
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted-foreground">
          {formatHours(squad.outsiders.totalHours)} lançadas nas tarefas desta squad por{' '}
          {squad.outsiders.people.length === 1 ? 'uma pessoa que não está' : `${squad.outsiders.people.length} pessoas que não estão`} no time cadastrado:{' '}
          {squad.outsiders.people.map((o) => `${o.name} (${formatHours(o.hours)})`).join(', ')}.
        </p>
      )}
    </section>
  );
}
