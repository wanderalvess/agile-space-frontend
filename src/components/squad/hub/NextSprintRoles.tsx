'use client';

/**
 * Próxima sprint, por papel: as horas já alocadas nas issues da sprint futura do quadro no Jira (Developer, QA...),
 * pessoa a pessoa. O servidor lê o Jira na hora com o token de quem abre; só a liderança vê. Só leitura.
 */

import { useState } from 'react';
import { proximaSprintApi } from '@/app/squad/cockpit-api';
import { useJiraReport } from '@/hooks/useJiraReport';
import { fitText, hoursText, loadText, sprintPeriod, type ProximaSprintData, type ProximaSprintPapel } from '@/lib/proxima-sprint';
import { cn } from '@/lib/utils';


function loadTone(pct: number | null): string {
  if (pct === null) return 'text-muted-foreground';
  if (pct > 120) return 'text-red-600 dark:text-red-400';
  if (pct > 100) return 'text-amber-600 dark:text-amber-400';
  return 'text-foreground';
}

function RoleCard({ p, selected, onPick }: { p: ProximaSprintPapel; selected: boolean; onPick: () => void }) {
  const hasPeople = p.pessoas > 0;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected ? 'border-primary bg-accent/50' : 'border-border hover:bg-accent/30',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">{p.papel}</h3>
        {hasPeople && <span className="text-[13px] text-muted-foreground">{p.pessoas} {p.pessoas === 1 ? 'pessoa' : 'pessoas'}</span>}
      </div>
      <p className="text-2xl font-bold tabular-nums text-foreground">
        {hoursText(p.horas)}
        {p.capacidadeH !== null && <span className="text-sm font-semibold text-muted-foreground"> de {hoursText(p.capacidadeH)}</span>}
      </p>
      {p.capacidadeH !== null && (
        <p className={cn('text-[13px] font-semibold', loadTone(p.cargaPct))}>
          {loadText(p.cargaPct)} da capacidade · {fitText(p.horas, p.capacidadeH)}
        </p>
      )}
      <p className="text-[13px] text-muted-foreground">
        {p.itens} {p.itens === 1 ? 'item' : 'itens'}
        {p.semEstimativa > 0 && ` · ${p.semEstimativa} sem estimativa`}
      </p>
    </button>
  );
}

export function NextSprintRoles({ squadId }: { squadId: string }) {
  const state = useJiraReport<ProximaSprintData>(`${squadId}|proxima-sprint`, () => proximaSprintApi.get(squadId));
  const [picked, setPicked] = useState<string | null>(null);
  const data = state.data;

  if (state.loading && !data) return <p className="text-sm text-muted-foreground">Buscando a próxima sprint no Jira…</p>;
  if (state.error && !data) {
    return <p role="alert" className="text-sm text-muted-foreground">{state.error}</p>;
  }
  if (!data) return null;
  if (!data.encontrada || !data.sprint) {
    return <p className="text-sm text-muted-foreground">O quadro não tem uma próxima sprint criada no Jira. Crie a sprint futura lá e volte aqui.</p>;
  }
  const current = data.papeis.find((p) => p.papel === picked) ?? null;
  return (
    <>
      <p className="mb-3 text-[13px] text-foreground">
        <span className="font-semibold">{data.sprint.nome ?? 'Próxima sprint'}</span> · {sprintPeriod(data.sprint)} ·{' '}
        <span className="tabular-nums">{hoursText(data.horasTotais)}</span> em {data.itensTotais} {data.itensTotais === 1 ? 'item' : 'itens'}
        {data.itensSemEstimativa > 0 && ` · ${data.itensSemEstimativa} sem estimativa`}
        {data.itensSemResponsavel > 0 && ` · ${data.itensSemResponsavel} sem responsável`}
      </p>
      {data.capacidadeH !== null ? (
        <p className="mb-3 text-[13px] text-foreground">
          <span className="font-semibold">Capacidade do time: {hoursText(data.capacidadeH)}</span> em {data.diasUteis} dias úteis, sem feriados e ausências.{' '}
          <span className={cn('font-semibold', loadTone(data.cargaPct))}>{loadText(data.cargaPct)} ocupada · {fitText(data.horasTotais, data.capacidadeH)}.</span>
        </p>
      ) : (
        <p role="status" className="mb-3 text-[13px] text-muted-foreground">A sprint não tem datas no Jira: a capacidade das pessoas não foi calculada.</p>
      )}
      {data.truncado && <p role="status" className="mb-3 text-[13px] text-muted-foreground">A sprint tem mais de 500 itens: os números mostram só os 500 primeiros.</p>}
      {data.papeis.length === 0 ? (
        <p className="text-sm text-muted-foreground">A próxima sprint ainda não tem issues.</p>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {data.papeis.map((p) => (
              <RoleCard key={p.papel} p={p} selected={p.papel === current?.papel} onPick={() => setPicked(p.papel === picked ? null : p.papel)} />
            ))}
          </div>
          {current && current.detalhe.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <h4 className="mb-1 text-sm font-bold text-foreground">{current.papel}: pessoa a pessoa</h4>
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[13px] text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">Pessoa</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Alocadas</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Capacidade</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Carga</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Itens</th>
                    <th scope="col" className="py-2 font-semibold">Sinal</th>
                  </tr>
                </thead>
                <tbody>
                  {current.detalhe.map((m) => (
                    <tr key={m.nome} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="py-2 pr-3 font-medium text-foreground">{m.nome}</th>
                      <td className="py-2 pr-3 text-right tabular-nums">{hoursText(m.horas)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{m.capacidadeH === null ? '—' : hoursText(m.capacidadeH)}</td>
                      <td className={cn('py-2 pr-3 text-right tabular-nums', loadTone(m.cargaPct))}>{loadText(m.cargaPct)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{m.itens}</td>
                      <td className="py-2 text-muted-foreground">{m.sinal ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-muted-foreground">Escolha um papel para ver as pessoas dele.</p>
          )}
        </>
      )}
    </>
  );
}
