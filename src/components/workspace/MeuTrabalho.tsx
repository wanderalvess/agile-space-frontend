'use client';

/**
 * "Meu espaço › Meu trabalho": as issues em que a pessoa lançou horas no Jira, com período (14 dias de padrão), filtros,
 * stack e observação escritas na própria linha. As horas vêm do Jira e não mudam aqui; stack e observação são só dela.
 * Também guarda o trabalho feito fora do Jira (MEU-n) e importa observações de uma planilha de controle.
 *
 * Segue o kit do Meu espaço (título de seção, pílulas, campos): o resumo cabe numa linha e "sem stack"/"sem observação"
 * filtram com um clique. Acima da lista, as horas por dia, o tempo por stack e os resumos prontos para copiar.
 * No celular a tabela vira cartões (o mesmo DOM, só o CSS muda).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Plus } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { FIELD, FOCUS_RING } from '@/components/room-kit';
import { Button } from '@/components/ui/button';
import { ConnectJiraLink } from '@/components/profile/ConnectJiraLink';
import {
  EMPTY_FILTERS, MAX_OBS, PERIOD_PRESETS, STACKS, filterItems, hoursText, isoDay, periodRange, presetRange, shortDate, typesOf, validRange,
  type PeriodId, type WorkFilters, type WorkItem, type WorkResult,
} from '@/lib/meu-trabalho';
import {
  PLAIN_CALENDAR, dayBars, groupByDay, groupByParent, hasDays, onlyDays, stackTotals, workCsv,
  type DayBar, type WorkCalendar, type WorkGroup, type WorkView,
} from '@/lib/meu-trabalho-visao';
import { downloadTextFile } from '@/lib/roster/csv';
import { cn } from '@/lib/utils';
import { ImportarPlanilhaDialog } from './ImportarPlanilhaDialog';
import { meuEspacoApi } from './meu-espaco-api';
import { meuTrabalhoApi } from './meu-trabalho-api';
import { ResumoPronto } from './ResumoPronto';
import { HorasPorDia, OndeFoiOTempo } from './TrabalhoGraficos';
import { TrabalhoManualDialog } from './TrabalhoManualDialog';
import { FIELD_LABEL, SubTabs, WorkspaceSectionHeader } from './workspace-ui';

/** Cor do tipo pelo nome que o Jira usa (em português ou inglês). */
function typeTone(tipo: string): string {
  const t = tipo.toLowerCase();
  if (t === 'fora do jira') return 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (t.includes('defeito') || t.includes('bug')) return 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200';
  if (t.includes('sub')) return 'bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200';
  if (t.includes('hist') || t.includes('story')) return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200';
  if (t.includes('tarefa') || t.includes('task')) return 'bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200';
  return 'bg-muted text-foreground';
}

const CONTROL = cn(FIELD, 'h-10');
const CELL = cn(FIELD, 'h-9 min-w-0 px-2.5');
const MOBILE_LABEL = cn(FIELD_LABEL, 'mb-1 hidden max-md:block');

/** Grava a stack e a observação de uma linha: no MEU-n vão junto o nome, a data e as horas que já tinha. */
function saveItem(item: WorkItem, note: { stack: string; observacao: string }) {
  return item.manual
    ? meuTrabalhoApi.updateManual(item.chave, { titulo: item.titulo, data: item.ultimoDia, horas: item.horasTotais ?? item.horas, ...note })
    : meuTrabalhoApi.saveNote(item.chave, note);
}

function Row({ item, jiraUrl, selected, onSelect, onSaved, onOpenManual }: {
  item: WorkItem;
  jiraUrl?: string;
  selected: boolean;
  onSelect: (chave: string, on: boolean) => void;
  onSaved: (chave: string, stack: string, observacao: string) => void;
  onOpenManual: (item: WorkItem) => void;
}) {
  const issueUrl = jiraUrl ? `${jiraUrl}/browse/${item.chave}` : undefined;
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
  const pending = useRef(0);
  // A mesma tarefa pode estar em outra linha (visão por dia) ou mudar em lote: sem gravação em curso, vale o que chegou.
  useEffect(() => {
    if (pending.current === 0) latest.current = { stack: item.stack, observacao: item.observacao };
  }, [item.stack, item.observacao]);

  function save(patch: { stack?: string; observacao?: string }) {
    latest.current = { ...latest.current, ...patch };
    pending.current += 1;
    queue.current = queue.current.then(async () => {
      setError(null);
      try {
        const n = await saveItem(item, latest.current);
        onSaved(item.chave, n.stack, n.observacao);
      } catch (e) {
        setError((e as Error)?.message || 'Não foi possível salvar.');
      } finally {
        pending.current -= 1;
      }
    });
  }

  return (
    <tr className="border-b border-border/60 align-middle last:border-0 max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:px-4 max-md:py-3.5">
      <td className="whitespace-nowrap px-3 py-2.5 max-md:p-0">
        <input
          type="checkbox"
          aria-label={`Selecionar ${item.chave}`}
          checked={selected}
          onChange={(e) => onSelect(item.chave, e.target.checked)}
          className={cn('mr-2.5 h-[18px] w-[18px] cursor-pointer rounded align-middle accent-primary max-sm:h-6 max-sm:w-6', FOCUS_RING)}
        />
        {item.manual ? (
          <button
            type="button"
            onClick={() => onOpenManual(item)}
            aria-label={`Editar ${item.chave}`}
            className={cn('rounded text-sm font-semibold text-foreground underline decoration-dotted underline-offset-4 hover:text-primary', FOCUS_RING)}
          >
            {item.chave}
          </button>
        ) : issueUrl ? (
          <a href={issueUrl} target="_blank" rel="noreferrer" className={cn('rounded text-sm font-semibold text-primary hover:underline', FOCUS_RING)}>{item.chave}</a>
        ) : (
          <span className="text-sm font-semibold text-foreground">{item.chave}</span>
        )}
        <span className="ml-2 text-xs text-muted-foreground md:ml-7 md:block">{shortDate(item.ultimoDia)}</span>
      </td>
      <td className="break-words px-3 py-2.5 text-sm leading-snug text-foreground max-md:col-span-2 max-md:p-0">
        {item.titulo}
        {/* As horas vão na subtarefa ("Codificação", "Defeito"…); a principal diz de que trabalho se trata. */}
        {item.principal && (
          <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
            {'↳ '}
            {jiraUrl ? (
              <a href={`${jiraUrl}/browse/${item.principal}`} target="_blank" rel="noreferrer" className={cn('rounded font-semibold hover:text-primary hover:underline', FOCUS_RING)}>{item.principal}</a>
            ) : (
              <span className="font-semibold">{item.principal}</span>
            )}
            {item.principalTitulo ? ` · ${item.principalTitulo}` : null}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 max-md:col-span-2 max-md:p-0">
        <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', typeTone(item.tipo))}>{item.tipo}</span>
      </td>
      {/* No celular as horas sobem para a primeira linha do cartão, ao lado do número. */}
      <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold tabular-nums text-foreground max-md:col-start-2 max-md:row-start-1 max-md:p-0">{hoursText(item.horas)}</td>
      <td className="px-3 py-2.5 max-md:col-span-2 max-md:p-0">
        <span className={MOBILE_LABEL} aria-hidden="true">Stack</span>
        <select aria-label={`Stack de ${item.chave}`} className={CELL} value={item.stack} onChange={(e) => save({ stack: e.target.value })}>
          <option value="">—</option>
          {STACKS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </td>
      <td className="px-3 py-2.5 max-md:col-span-2 max-md:p-0">
        <span className={MOBILE_LABEL} aria-hidden="true">Observação</span>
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
        {item.herdadaDe && <p className="mt-1 text-xs text-muted-foreground">Da anotação de {item.herdadaDe}. Ao mudar aqui, fica só nesta subtarefa.</p>}
        {error && <p role="alert" className="mt-1 break-words text-xs text-destructive">{error}</p>}
      </td>
    </tr>
  );
}

/** Contador do resumo que também filtra: um clique mostra só as que faltam, outro volta a mostrar todas. */
function QuickFilter({ label, count, on, onToggle }: { label: string; count: number; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors max-sm:h-11',
        FOCUS_RING,
        on ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
      )}
    >
      {label}
      <span className="tabular-nums text-foreground">{count}</span>
    </button>
  );
}

export function MeuTrabalho() {
  const [preset, setPreset] = useState<PeriodId>('14');
  const initial = useMemo(() => presetRange(14), []);
  const [custom, setCustom] = useState(initial);
  const [filters, setFilters] = useState<WorkFilters>(EMPTY_FILTERS);
  const [data, setData] = useState<WorkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualItem, setManualItem] = useState<WorkItem | null>(null);
  const [cal, setCal] = useState<WorkCalendar>(PLAIN_CALENDAR);
  const [bar, setBar] = useState<DayBar | null>(null);
  const [view, setView] = useState<WorkView>('lista');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [bulk, setBulk] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  // Muda a cada marcação em lote: as linhas renascem com o valor novo.
  const [bulkRound, setBulkRound] = useState(0);
  const reload = () => setAttempt((n) => n + 1);
  function openManual(item: WorkItem | null) {
    // Na visão de um dia a linha mostra só as horas daquele dia: a edição abre com o trabalho inteiro.
    setManualItem(item ? data?.itens.find((i) => i.chave === item.chave) ?? item : null);
    setManualOpen(true);
  }

  const range = useMemo(() => {
    if (preset === 'custom') return custom;
    return periodRange(preset, cal.sprint);
  }, [preset, custom, cal.sprint]);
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

  // Feriados, folgas e datas da sprint: enfeitam o gráfico e ligam o período "Esta sprint"; sem eles a tela segue.
  useEffect(() => {
    if (rangeError) return;
    let alive = true;
    meuEspacoApi.calendario(range.de, range.ate).then((c) => {
      if (!alive) return;
      // Mesma sprint = mesmo objeto, para não reler as horas à toa.
      setCal((cur) => ({ ...c, sprint: JSON.stringify(cur.sprint) === JSON.stringify(c.sprint) ? cur.sprint : c.sprint }));
    }, () => {});
    return () => { alive = false; };
  }, [range.de, range.ate, rangeError]);

  // Período novo: o dia escolhido e a seleção eram do anterior.
  useEffect(() => { setBar(null); setSelected(new Set()); }, [range.de, range.ate]);

  function saved(chave: string, stack: string, observacao: string) {
    setData((cur) => (cur ? { ...cur, itens: cur.itens.map((i) => (i.chave === chave ? { ...i, stack, observacao, herdadaDe: undefined } : i)) } : cur));
  }

  const itens = useMemo(() => data?.itens ?? [], [data]);
  // Um tipo escolhido que não existe no período novo deixa de filtrar (o seletor já mostra "Todos").
  const tipos = useMemo(() => typesOf(itens), [itens]);
  const effective = useMemo(() => (filters.tipo && !tipos.includes(filters.tipo) ? { ...filters, tipo: '' } : filters), [filters, tipos]);
  const daySet = useMemo(() => (bar ? new Set(bar.days) : null), [bar]);
  const inDay = useMemo(() => (daySet ? onlyDays(itens, daySet) : itens), [itens, daySet]);
  const visible = useMemo(() => filterItems(inDay, effective), [inDay, effective]);
  const withDays = useMemo(() => hasDays(itens), [itens]);
  const bars = useMemo(
    () => (data && withDays ? dayBars(itens, data.de, data.ate, cal, isoDay(new Date())).map((b) => (data.truncado ? { ...b, empty: false } : b)) : []),
    [data, itens, withDays, cal],
  );
  const stacks = useMemo(() => stackTotals(inDay), [inDay]);
  const groups = useMemo<WorkGroup[]>(() => {
    if (view === 'dia' && withDays) return groupByDay(filterItems(itens, effective), daySet ?? undefined);
    if (view === 'principal') return groupByParent(visible);
    return [{ id: '', name: '', hours: 0, items: visible }];
  }, [view, withDays, itens, effective, daySet, visible]);
  const chosen = useMemo(() => visible.filter((i) => selected.has(i.chave)), [visible, selected]);
  const total = visible.reduce((a, i) => a + i.horas, 0);
  // Os contadores olham o período inteiro (com busca e tipo), não o próprio filtro de "faltando".
  const base = useMemo(() => filterItems(inDay, { ...effective, stack: effective.stack === '__none' ? '' : effective.stack, onlyNoNote: false }), [inDay, effective]);
  const noStack = base.filter((i) => !i.stack).length;
  const noNote = base.filter((i) => !i.observacao).length;
  const filtered = bar || effective.query || effective.tipo || effective.stack || effective.onlyNoNote;

  const clearFilters = () => { setFilters(EMPTY_FILTERS); setBar(null); };

  const periodItems: { id: PeriodId; label: string }[] = [
    { id: 'semana', label: 'Esta semana' },
    { id: '14', label: '14 dias' },
    ...(cal.sprint ? [{ id: 'sprint' as const, label: 'Esta sprint' }] : []),
    { id: 'mes', label: 'Este mês' },
    { id: 'custom', label: 'Personalizado' },
  ];

  function select(chave: string, on: boolean) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(chave); else next.delete(chave);
      return next;
    });
  }

  /** Marca a mesma stack em todas as selecionadas, poucas por vez; a que falhar continua selecionada. */
  async function markStack(stack: string) {
    setBulk({ busy: true, error: null });
    const done = new Map<string, { stack: string; observacao: string }>();
    const failed: string[] = [];
    for (let i = 0; i < chosen.length; i += 4) {
      await Promise.all(chosen.slice(i, i + 4).map(async (item) => {
        try {
          const n = await saveItem(item, { stack, observacao: item.observacao });
          done.set(item.chave, { stack: n.stack, observacao: n.observacao });
        } catch {
          failed.push(item.chave);
        }
      }));
    }
    setData((cur) => (cur ? { ...cur, itens: cur.itens.map((i) => (done.has(i.chave) ? { ...i, ...done.get(i.chave), herdadaDe: undefined } : i)) } : cur));
    setBulkRound((n) => n + 1);
    setSelected(new Set(failed));
    setBulk({ busy: false, error: failed.length ? `Não foi possível marcar ${failed.join(', ')}. Tente de novo.` : null });
  }

  function exportCsv() {
    downloadTextFile(`meu-trabalho-${range.de}-a-${range.ate}.csv`, workCsv(visible));
  }

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Meu trabalho no Jira">
      <WorkspaceSectionHeader
        title="Meu trabalho"
        subtitle="As tarefas em que você lançou horas no Jira e o que fez fora dele. Prontas para a daily, o 1:1 e o seu controle."
        action={
          <>
            <Button type="button" variant="outline" onClick={() => setImportOpen(true)} className="max-sm:h-11 max-sm:flex-1 max-sm:px-2 max-sm:[&>svg]:hidden">
              <FileSpreadsheet className="mr-1.5 h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Importar planilha
            </Button>
            <Button type="button" variant="outline" onClick={exportCsv} disabled={visible.length === 0 || loading} className="max-sm:h-11 max-sm:flex-1 max-sm:px-2 max-sm:[&>svg]:hidden">
              <Download className="mr-1.5 h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Exportar para Excel
            </Button>
            <Button type="button" onClick={() => openManual(null)} className="max-sm:h-11 max-sm:w-full">
              <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Adicionar trabalho fora do Jira
            </Button>
          </>
        }
      />
      <ImportarPlanilhaDialog open={importOpen} onOpenChange={setImportOpen} onImported={reload} />
      <TrabalhoManualDialog open={manualOpen} item={manualItem} onOpenChange={setManualOpen} onSaved={reload} onDeleted={reload} />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <SubTabs role="group" label="Período" items={periodItems} value={preset} onChange={setPreset} />
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" aria-label="De" className={cn(CONTROL, 'w-auto')} value={custom.de} onChange={(e) => setCustom({ ...custom, de: e.target.value })} />
              <span className="text-sm text-muted-foreground">até</span>
              <input type="date" aria-label="Até" className={cn(CONTROL, 'w-auto')} value={custom.ate} onChange={(e) => setCustom({ ...custom, ate: e.target.value })} />
              <div role="group" aria-label="Atalhos do período" className="flex flex-wrap gap-1.5">
                {PERIOD_PRESETS.filter((p) => p.id !== '14').map((p) => (
                  <Button key={p.id} type="button" variant="outline" size="sm" className="max-sm:h-11" onClick={() => setCustom(presetRange(p.days))}>{p.label}</Button>
                ))}
              </div>
              {rangeError && <p role="alert" className="text-[13px] text-destructive">{rangeError}</p>}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
          <label className="col-span-2 flex min-w-0 flex-col gap-1.5 sm:col-span-1">
            <span className={FIELD_LABEL}>Buscar</span>
            <input type="search" className={CONTROL} placeholder="Número, nome, stack ou observação" value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FIELD_LABEL}>Tipo</span>
            <select className={CONTROL} value={effective.tipo} onChange={(e) => setFilters({ ...filters, tipo: e.target.value })}>
              <option value="">Todos</option>
              {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FIELD_LABEL}>Stack</span>
            <select className={CONTROL} value={filters.stack} onChange={(e) => setFilters({ ...filters, stack: e.target.value })}>
              <option value="">Todas</option>
              {STACKS.map((s) => <option key={s} value={s}>{s}</option>)}
              <option value="__none">Sem stack</option>
            </select>
          </label>
        </div>
      </div>

      {loading && <p aria-busy="true" className="text-sm text-muted-foreground">Lendo as suas horas no Jira…</p>}
      {error && !loading && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{error}</p>
          {/* Sem a conta do Jira no login, o caminho é conectar no perfil (tentar de novo não resolve). */}
          {/conta do jira|seu jira/i.test(error) && <ConnectJiraLink />}
          <Button type="button" variant="outline" onClick={reload}>Tentar de novo</Button>
        </div>
      )}

      {data && !error && !loading && !rangeError && (
        <>
          {data.truncado && (
            <p role="status" className="text-[13px] text-muted-foreground">O período tem muitas tarefas e só as primeiras foram lidas. Escolha um período menor para ver tudo.</p>
          )}
          {itens.length > 0 && (
            <>
              <div className={cn('grid gap-4', bars.length > 0 && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
                {bars.length > 0 && <HorasPorDia bars={bars} target={cal.horasPorDia} selected={bar?.id ?? null} onSelect={setBar} />}
                <OndeFoiOTempo stacks={stacks} selected={filters.stack} onSelect={(stack) => setFilters({ ...filters, stack })} />
              </div>
              {withDays && <ResumoPronto items={itens} de={data.de} ate={data.ate} />}
            </>
          )}
          <div className={cn(PAGE_CARD, 'overflow-hidden')}>
            {itens.length > 0 && (
              <div className="border-b border-border px-4 py-3">
                <SubTabs role="group" label="Ver como" value={view} onChange={setView}
                  items={[{ id: 'lista', label: 'Lista' }, ...(withDays ? [{ id: 'dia' as const, label: 'Por dia' }] : []), { id: 'principal', label: 'Por issue principal' }]} />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
              <p className="text-sm text-foreground">
                <b className="tabular-nums">{visible.length}</b> {visible.length === 1 ? 'tarefa' : 'tarefas'} ·{' '}
                <b className="tabular-nums">{hoursText(total)}</b>
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Mostrar só o que falta">
                <QuickFilter label="Sem stack" count={noStack} on={filters.stack === '__none'}
                  onToggle={() => setFilters({ ...filters, stack: filters.stack === '__none' ? '' : '__none' })} />
                <QuickFilter label="Sem observação" count={noNote} on={filters.onlyNoNote}
                  onToggle={() => setFilters({ ...filters, onlyNoNote: !filters.onlyNoNote })} />
              </div>
              {filtered && (
                <button type="button" onClick={clearFilters} className={cn('ml-auto rounded text-[13px] font-semibold text-primary hover:underline max-sm:min-h-11', FOCUS_RING)}>
                  Limpar filtros
                </button>
              )}
            </div>
            {(chosen.length > 0 || bulk.error) && (
              <div className="flex flex-wrap items-center gap-2 border-b border-border bg-primary/5 px-4 py-2.5">
                {chosen.length > 0 && (
                  <>
                    <strong className="text-sm text-foreground" aria-live="polite">{chosen.length} {chosen.length === 1 ? 'selecionada' : 'selecionadas'}</strong>
                    <span className="text-[13px] text-muted-foreground">Marcar stack em todas:</span>
                    {STACKS.map((s) => (
                      <Button key={s} type="button" variant="outline" size="sm" className="rounded-full max-sm:h-11" disabled={bulk.busy} onClick={() => void markStack(s)}>{s}</Button>
                    ))}
                    <Button type="button" variant="ghost" size="sm" className="max-sm:h-11" disabled={bulk.busy} onClick={() => setSelected(new Set())}>Limpar seleção</Button>
                  </>
                )}
                {bulk.error && <p role="alert" className="w-full break-words text-[13px] text-destructive">{bulk.error}</p>}
              </div>
            )}
            {visible.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-base font-semibold text-foreground">{itens.length === 0 ? 'Nenhuma hora lançada neste período' : 'Nenhuma tarefa com esses filtros'}</p>
                <p className="mb-3 mt-1 text-sm text-muted-foreground">
                  {itens.length === 0 ? 'Escolha um período maior, ou registre o que fez fora do Jira.' : 'Amplie o período ou limpe os filtros.'}
                </p>
                {itens.length > 0 && <Button type="button" variant="outline" onClick={clearFilters}>Limpar filtros</Button>}
              </div>
            ) : (
              <table className="w-full border-collapse max-md:block">
                <thead className="max-md:hidden">
                  <tr className="bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="w-[11rem] px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todas"
                        checked={chosen.length === visible.length}
                        onChange={(e) => setSelected(new Set(e.target.checked ? visible.map((i) => i.chave) : []))}
                        className={cn('mr-2.5 h-[18px] w-[18px] cursor-pointer rounded align-middle accent-primary', FOCUS_RING)}
                      />
                      Issue
                    </th>
                    <th scope="col" className="px-3 py-2.5">Nome</th>
                    <th scope="col" className="w-[10rem] px-3 py-2.5">Tipo</th>
                    <th scope="col" className="w-20 px-3 py-2.5 text-right">Horas</th>
                    <th scope="col" className="w-32 px-3 py-2.5">Stack</th>
                    <th scope="col" className="w-[30%] px-3 py-2.5">Observação</th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.id} className="border-b border-border last:border-0 max-md:block">
                    {g.name && (
                      <tr className="border-b border-border/60 bg-muted/30 max-md:block">
                        <th scope="rowgroup" colSpan={6} className="px-4 py-2.5 text-left text-[13px] font-semibold text-foreground max-md:block">
                          <span className="flex justify-between gap-3"><span className="min-w-0 break-words">{g.name}</span><span className="shrink-0 tabular-nums">{hoursText(g.hours)}</span></span>
                        </th>
                      </tr>
                    )}
                    {g.items.map((i) => (
                      <Row key={`${i.chave}:${bulkRound}`} item={i} jiraUrl={i.manual ? undefined : data.jiraUrl || undefined}
                        selected={selected.has(i.chave)} onSelect={select} onSaved={saved} onOpenManual={openManual} />
                    ))}
                  </tbody>
                ))}
              </table>
            )}
            <div className="flex flex-wrap justify-between gap-2 border-t border-border bg-muted/50 px-4 py-3 text-sm">
              <span className="text-muted-foreground">Stack e observação ficam só para você. As horas vêm do Jira; as do trabalho fora do Jira (MEU-…) são as que você escreveu.</span>
              <span className="font-bold text-foreground">Total: {hoursText(total)}</span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
