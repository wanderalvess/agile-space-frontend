'use client';

/**
 * Próxima sprint, por papel: as horas já alocadas nas issues da sprint futura do quadro no Jira (Developer, QA...),
 * pessoa a pessoa. O servidor lê o Jira na hora com o token de quem abre; só a liderança vê. Só leitura.
 */

import { Fragment, useState } from 'react';
import { proximaSprintApi } from '@/app/squad/cockpit-api';
import { useJiraReport } from '@/hooks/useJiraReport';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ORIGEM_TEXT, capacityPreview, fitText, hoursText, loadText, parseField, sprintPeriod,
  type ProximaSprintData, type ProximaSprintPapel, type ProximaSprintPessoa,
} from '@/lib/proxima-sprint';
import { cn } from '@/lib/utils';


function loadTone(pct: number | null): string {
  if (pct === null) return 'text-muted-foreground';
  if (pct > 120) return 'text-red-600 dark:text-red-400';
  if (pct > 100) return 'text-amber-600 dark:text-amber-400';
  return 'text-foreground';
}

/** Formulário da capacidade de uma pessoa, como a planilha: dias de codificação/teste e de regressivo vezes horas por dia. */
function CapacityForm({ squadId, sprintId, m, onSaved, onCancel }: {
  squadId: string; sprintId: string; m: ProximaSprintPessoa; onSaved: () => void; onCancel: () => void;
}) {
  const [cod, setCod] = useState(String(m.cap?.diasCodTeste ?? ''));
  const [reg, setReg] = useState(String(m.cap?.diasRegressivo ?? ''));
  const [dia, setDia] = useState(String(m.cap?.horasPorDia ?? ''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = parseField(cod, 31);
  const r = parseField(reg, 31);
  const d = parseField(dia, 24);
  const valid = c !== null && r !== null && d !== null;

  async function save() {
    if (!valid || !m.cap) return;
    setSaving(true);
    setError(null);
    try {
      await proximaSprintApi.salvar(squadId, m.cap.contaId, { sprintId, diasCodTeste: c, diasRegressivo: r, horasPorDia: d });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a capacidade agora.');
      setSaving(false);
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, id: string) => (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-foreground" htmlFor={id}>
      {label}
      <Input id={id} inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} className="h-10 w-32" />
    </label>
  );
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-accent/30 p-3">
      <p className="text-[13px] text-muted-foreground">
        Capacidade de <span className="font-semibold text-foreground">{m.nome}</span> nesta sprint, como na planilha: (dias de codificação e teste + dias de regressivo) x horas por dia. Com os dois campos de dias em 0, o sistema volta a calcular pelo calendário.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        {field('Dias de codificação e teste', cod, setCod, `cod-${m.cap?.contaId}`)}
        {field('Dias de regressivo', reg, setReg, `reg-${m.cap?.contaId}`)}
        {field('Horas por dia', dia, setDia, `dia-${m.cap?.contaId}`)}
        <p className="pb-2 text-sm font-semibold tabular-nums text-foreground">
          {valid ? `= ${hoursText(capacityPreview(c, r, d))}` : 'Preencha números válidos'}
        </p>
      </div>
      {error && <p role="alert" className="text-[13px] text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" onClick={save} disabled={!valid || saving}>{saving ? 'Salvando…' : 'Salvar capacidade'}</Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancelar</Button>
      </div>
    </div>
  );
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
  const [editing, setEditing] = useState<string | null>(null);
  const data = state.data;

  if (state.loading && !data) return <p className="text-sm text-muted-foreground">Buscando a próxima sprint no Jira…</p>;
  if (state.error && !data) {
    return <p role="alert" className="text-sm text-muted-foreground">{state.error}</p>;
  }
  if (!data) return null;
  if (!data.encontrada || !data.sprint) {
    return <p className="text-sm text-muted-foreground">O quadro não tem uma próxima sprint criada no Jira. Crie a sprint futura lá e volte aqui.</p>;
  }
  const sprintId = data.sprint.id;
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
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[13px] text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">Pessoa</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Alocadas</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Capacidade</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Carga</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Itens</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Sinal</th>
                    <th scope="col" className="py-2"><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {current.detalhe.map((m) => (
                    <Fragment key={m.nome}>
                      <tr className="border-b border-border/60 last:border-0">
                        <th scope="row" className="py-2 pr-3 font-medium text-foreground">{m.nome}</th>
                        <td className="py-2 pr-3 text-right tabular-nums">{hoursText(m.horas)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {m.capacidadeH === null ? '—' : hoursText(m.capacidadeH)}
                          {m.cap && <span className="block text-[12px] font-normal text-muted-foreground">{ORIGEM_TEXT[m.cap.origem]}</span>}
                        </td>
                        <td className={cn('py-2 pr-3 text-right tabular-nums', loadTone(m.cargaPct))}>{loadText(m.cargaPct)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{m.itens}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{m.sinal ?? '—'}</td>
                        <td className="py-2 text-right">
                          {m.cap && (
                            <Button type="button" variant="outline" size="sm" aria-label={`Preencher a capacidade de ${m.nome}`} onClick={() => setEditing(editing === m.nome ? null : m.nome)}>
                              Preencher
                            </Button>
                          )}
                        </td>
                      </tr>
                      {editing === m.nome && m.cap && (
                        <tr>
                          <td colSpan={7} className="pb-3">
                            <CapacityForm squadId={squadId} sprintId={sprintId} m={m} onCancel={() => setEditing(null)}
                              onSaved={() => { setEditing(null); state.reload(); }} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
