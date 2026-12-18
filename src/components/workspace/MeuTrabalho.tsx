'use client';

/**
 * "Meu espaço › Meu trabalho": as issues em que a pessoa lançou horas no Jira, com período (14 dias de padrão), filtros,
 * stack e observação escritas na própria linha. As horas vêm do Jira e não mudam aqui; stack e observação são só dela.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGE_CARD } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_PRESET, EMPTY_FILTERS, MAX_OBS, PERIOD_PRESETS, STACKS, filterItems, hoursText, presetRange, shortDate, typesOf, validRange,
  type WorkFilters, type WorkItem, type WorkResult,
} from '@/lib/meu-trabalho';
import { cn } from '@/lib/utils';
import { meuTrabalhoApi } from './meu-trabalho-api';

const TYPE_STYLE: Record<string, string> = {
  Bug: 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200',
  Tarefa: 'bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  'História': 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  Subtarefa: 'bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
};
const FIELD = 'h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const CELL = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn(PAGE_CARD, 'min-w-[9rem] flex-1 px-4 py-3')}>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
    </div>
  );
}

function Row({ item, issueUrl, onSaved }: { item: WorkItem; issueUrl?: string; onSaved: (chave: string, stack: string, observacao: string) => void }) {
  const [obs, setObs] = useState(item.observacao);
  const [error, setError] = useState<string | null>(null);
  // Só acompanha o servidor quando o valor salvo muda de verdade (não no primeiro efeito, que apagava o que já foi digitado).
  const savedObs = useRef(item.observacao);
  useEffect(() => {
    if (savedObs.current === item.observacao) return;
    savedObs.current = item.observacao;
    setObs(item.observacao);
  }, [item.observacao]);
  // As gravações da linha saem uma de cada vez e com o valor mais novo de cada campo: sair da observação e logo
  // trocar a stack não pode deixar a resposta mais lenta voltar o valor antigo.
  const latest = useRef({ stack: item.stack, observacao: item.observacao });
  const queue = useRef<Promise<void>>(Promise.resolve());

  function save(patch: { stack?: string; observacao?: string }) {
    latest.current = { ...latest.current, ...patch };
    queue.current = queue.current.then(async () => {
      setError(null);
      try {
        const n = await meuTrabalhoApi.saveNote(item.chave, latest.current);
        onSaved(item.chave, n.stack, n.observacao);
      } catch (e) {
        setError((e as Error)?.message || 'Não foi possível salvar.');
      }
    });
  }

  return (
    <tr className="border-b border-border/60 align-middle last:border-0">
      <td className="px-3 py-2.5">
        {issueUrl ? (
          <a href={issueUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:underline">{item.chave}</a>
        ) : (
          <span className="text-sm font-semibold text-foreground">{item.chave}</span>
        )}
        <div className="text-xs text-muted-foreground">{shortDate(item.ultimoDia)}</div>
      </td>
      <td className="min-w-[14rem] break-words px-3 py-2.5 text-sm leading-snug text-foreground">{item.titulo}</td>
      <td className="px-3 py-2.5">
        <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', TYPE_STYLE[item.tipo] ?? 'bg-muted text-foreground')}>{item.tipo}</span>
      </td>
      <td className="px-3 py-2.5 text-right text-sm font-semibold tabular-nums text-foreground">{hoursText(item.horas)}</td>
      <td className="px-3 py-2.5">
        <select aria-label={`Stack de ${item.chave}`} className={CELL} value={item.stack} onChange={(e) => save({ stack: e.target.value })}>
          <option value="">Escolher…</option>
          {STACKS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </td>
      <td className="min-w-[16rem] px-3 py-2.5">
        <input
          aria-label={`Observação de ${item.chave}`}
          className={CELL}
          type="text"
          maxLength={MAX_OBS}
          placeholder="Escreva uma observação"
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          onBlur={() => { if (obs.trim() !== item.observacao) save({ observacao: obs }); }}
        />
        {error && <p role="alert" className="mt-1 break-words text-xs text-destructive">{error}</p>}
      </td>
    </tr>
  );
}

export function MeuTrabalho() {
  const [preset, setPreset] = useState<string>(DEFAULT_PRESET);
  const initial = useMemo(() => presetRange(Number(DEFAULT_PRESET)), []);
  const [custom, setCustom] = useState(initial);
  const [filters, setFilters] = useState<WorkFilters>(EMPTY_FILTERS);
  const [data, setData] = useState<WorkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const range = useMemo(() => {
    if (preset === 'custom') return custom;
    const p = PERIOD_PRESETS.find((x) => x.id === preset);
    return presetRange(p ? p.days : Number(DEFAULT_PRESET));
  }, [preset, custom]);
  const rangeError = preset === 'custom' ? validRange(range.de, range.ate) : null;

  const load = useCallback(() => {
    if (rangeError) return () => {};
    let alive = true;
    setLoading(true);
    setError(null);
    meuTrabalhoApi.list(range.de, range.ate).then(
      (r) => { if (alive) { setData(r); setLoading(false); } },
      (e: unknown) => { if (alive) { setError((e as Error)?.message || 'Não foi possível ler o seu trabalho no Jira.'); setLoading(false); } },
    );
    return () => { alive = false; };
  }, [range.de, range.ate, rangeError]);

  useEffect(() => load(), [load, attempt]);

  function saved(chave: string, stack: string, observacao: string) {
    setData((cur) => (cur ? { ...cur, itens: cur.itens.map((i) => (i.chave === chave ? { ...i, stack, observacao } : i)) } : cur));
  }

  const itens = useMemo(() => data?.itens ?? [], [data]);
  // Um tipo escolhido que não existe no período novo deixa de filtrar (o seletor já mostra "Todos").
  const tipos = useMemo(() => typesOf(itens), [itens]);
  const effective = filters.tipo && !tipos.includes(filters.tipo) ? { ...filters, tipo: '' } : filters;
  const visible = useMemo(() => filterItems(itens, effective), [itens, effective]);
  const total = visible.reduce((a, i) => a + i.horas, 0);
  const noStack = visible.filter((i) => !i.stack).length;
  const noNote = visible.filter((i) => !i.observacao).length;

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Meu trabalho no Jira">
      <div>
        <h3 className="text-base font-bold text-foreground">Meu trabalho no Jira</h3>
        <p className="text-[13px] text-muted-foreground">
          As tarefas em que você lançou horas, com o tempo de cada uma. Marque a stack e escreva uma observação para lembrar depois.
        </p>
      </div>

      <div className={cn(PAGE_CARD, 'flex flex-col gap-3 p-4')}>
        <div role="group" aria-label="Período" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] font-semibold text-muted-foreground">Período</span>
          {[...PERIOD_PRESETS.map((p) => ({ id: p.id as string, label: p.label })), { id: 'custom', label: 'Personalizado' }].map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={preset === p.id}
              onClick={() => setPreset(p.id)}
              className={cn(
                'inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11',
                preset === p.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-accent',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">De
              <Input type="date" value={custom.de} onChange={(e) => setCustom({ ...custom, de: e.target.value })} className="h-10" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">Até
              <Input type="date" value={custom.ate} onChange={(e) => setCustom({ ...custom, ate: e.target.value })} className="h-10" />
            </label>
            {rangeError && <p role="alert" className="text-[13px] text-destructive">{rangeError}</p>}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-[13px] font-semibold text-muted-foreground">Buscar
            <input type="search" className={FIELD} placeholder="Número, nome, stack ou observação" value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">Tipo
            <select className={FIELD} value={effective.tipo} onChange={(e) => setFilters({ ...filters, tipo: e.target.value })}>
              <option value="">Todos</option>
              {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">Stack
            <select className={FIELD} value={filters.stack} onChange={(e) => setFilters({ ...filters, stack: e.target.value })}>
              <option value="">Todas</option>
              {STACKS.map((s) => <option key={s} value={s}>{s}</option>)}
              <option value="__none">Sem stack</option>
            </select>
          </label>
          <label className="flex h-10 cursor-pointer items-center gap-2 text-sm text-foreground">
            <input type="checkbox" className="h-[18px] w-[18px]" checked={filters.onlyNoNote} onChange={(e) => setFilters({ ...filters, onlyNoNote: e.target.checked })} />
            Só sem observação
          </label>
        </div>
      </div>

      {loading && <p aria-busy="true" className="text-sm text-muted-foreground">Lendo as suas horas no Jira…</p>}
      {error && !loading && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{error}</p>
          <Button type="button" variant="outline" onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</Button>
        </div>
      )}

      {data && !error && !loading && !rangeError && (
        <>
          {data.truncado && (
            <p role="status" className="text-[13px] text-muted-foreground">O período tem muitas tarefas e só as primeiras foram lidas. Escolha um período menor para ver tudo.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <Stat label="Tarefas no período" value={String(visible.length)} />
            <Stat label="Horas lançadas" value={hoursText(total)} />
            <Stat label="Sem stack" value={String(noStack)} />
            <Stat label="Sem observação" value={String(noNote)} />
          </div>
          <div className={cn(PAGE_CARD, 'overflow-hidden')}>
            {visible.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-base font-semibold text-foreground">{itens.length === 0 ? 'Nenhuma hora lançada neste período' : 'Nenhuma tarefa com esses filtros'}</p>
                <p className="mb-3 mt-1 text-sm text-muted-foreground">
                  {itens.length === 0 ? 'Escolha um período maior para ver mais do que você trabalhou.' : 'Amplie o período ou limpe os filtros.'}
                </p>
                {itens.length > 0 && <Button type="button" variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>Limpar filtros</Button>}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse">
                  <thead>
                    <tr className="bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                      <th scope="col" className="w-28 px-3 py-2.5">Issue</th>
                      <th scope="col" className="px-3 py-2.5">Nome</th>
                      <th scope="col" className="w-28 px-3 py-2.5">Tipo</th>
                      <th scope="col" className="w-24 px-3 py-2.5 text-right">Horas</th>
                      <th scope="col" className="w-36 px-3 py-2.5">Stack</th>
                      <th scope="col" className="w-72 px-3 py-2.5">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((i) => (
                      <Row key={i.chave} item={i} issueUrl={data.jiraUrl ? `${data.jiraUrl}/browse/${i.chave}` : undefined} onSaved={saved} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-2 border-t border-border bg-muted/50 px-4 py-3 text-sm">
              <span className="text-muted-foreground">{visible.length === 1 ? '1 tarefa no período' : `${visible.length} tarefas no período`}</span>
              <span className="font-bold text-foreground">Total: {hoursText(total)}</span>
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground">Stack e observação ficam salvas só para você, no portal. As horas vêm do Jira e não mudam aqui.</p>
        </>
      )}
    </section>
  );
}
