'use client';

/**
 * "Como está cada pessoa?": cada Dev e QA na sprint ativa, numa tabela só, com horas lançadas contra as esperadas,
 * itens por situação, horas restantes e a carga do que resta. Filtro por papel; clicar na pessoa abre os itens dela.
 * Vem do cockpit (regra fixa no servidor) e só a liderança vê.
 */

import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cockpitApi } from '@/app/squad/cockpit-api';
import { PAGE_CARD } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import { jiraIssueUrl } from '@/lib/discrepancias';
import type { CockpitData, CockpitPessoa } from '@/lib/squad-cockpit';
import type { SquadIssueSnapshot } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useSquadStore } from '@/store/useSquadStore';
import { leadershipOnlyView } from '@/lib/leadership-copy';
import { uniqueSeconds } from '@/lib/squad-metrics';

const nf = (v: number | null | undefined, unit = '') => (v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10).replace('.', ',')}${unit}`);

export type PeopleFilter = 'todos' | 'dev' | 'qa' | 'outros';

const FILTERS: readonly { id: PeopleFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'dev', label: 'Dev' },
  { id: 'qa', label: 'QA' },
  { id: 'outros', label: 'Outros papéis' },
];

function roleGroup(papel: string | null): PeopleFilter {
  const p = (papel ?? '').trim().toLowerCase();
  if (p === 'developer' || p.startsWith('desenvolvedor') || p === 'dev') return 'dev';
  if (p === 'qa' || p.includes('qa') || p.includes('quality')) return 'qa';
  return 'outros';
}

export function filterPeople(people: CockpitPessoa[], filter: PeopleFilter): CockpitPessoa[] {
  const list = filter === 'todos' ? people : people.filter((p) => roleGroup(p.papel) === filter);
  return [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function loadTone(pct: number | null): string {
  if (pct === null) return 'text-muted-foreground';
  if (pct > 150) return 'text-red-700 dark:text-red-400';
  if (pct > 120) return 'text-amber-700 dark:text-amber-400';
  return 'text-foreground';
}

/** Em andamento, depois a fazer, depois concluídos. */
const categoryOrder = (c: string | null | undefined) => (c === 'indeterminate' ? 0 : c === 'done' ? 2 : 1);

const CATEGORY: Record<string, string> = { done: 'Concluído', indeterminate: 'Em andamento', new: 'A fazer' };

/** Itens da sprint ativa desta pessoa: pela chave do roster ou, em dado antigo (chave interna do Jira), pelo nome. */
export function itemsOf(p: CockpitPessoa, issues: SquadIssueSnapshot[], sprintId: string | null | undefined): SquadIssueSnapshot[] {
  const acc = (p.contaId ?? '').trim().toLowerCase();
  const name = p.nome.trim().toLowerCase();
  return issues
    .filter((i) => !sprintId || i.sprintId === sprintId)
    .filter((i) => (acc && (i.assigneeId ?? '').trim().toLowerCase() === acc) || (!!name && (i.assigneeName ?? '').trim().toLowerCase() === name))
    .sort((a, b) => categoryOrder(a.statusCategory) - categoryOrder(b.statusCategory) || (a.jiraKey ?? '').localeCompare(b.jiraKey ?? ''));
}

function PersonItems({ items, jiraDomain, remaining }: { items: SquadIssueSnapshot[]; jiraDomain?: string | null; remaining: ReturnType<typeof uniqueSeconds> }) {
  if (items.length === 0) return <p className="py-2 text-[13px] text-muted-foreground">Nenhum item desta pessoa na sprint ativa.</p>;
  return (
    <ul className="flex flex-col divide-y divide-border/60">
      {items.map((i) => {
        const url = i.jiraKey ? jiraIssueUrl(jiraDomain, i.jiraKey) : null;
        const rem = i.remainingSec == null ? i.ownRemainingSec : remaining.get(i.jiraKey) ?? i.ownRemainingSec ?? i.remainingSec;
        return (
          <li key={i.jiraKey} className="grid grid-cols-[7rem_minmax(0,1fr)_8rem_5rem] items-baseline gap-3 py-1.5 text-[13px]">
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                {i.jiraKey}<span className="sr-only"> (abre no Jira)</span>
              </a>
            ) : (
              <span className="font-semibold">{i.jiraKey}</span>
            )}
            <span className="min-w-0 break-words text-foreground">{i.title ?? i.jiraKey}</span>
            <span className="text-muted-foreground">{i.status ?? CATEGORY[i.statusCategory ?? ''] ?? '—'}</span>
            <span className="text-right tabular-nums text-muted-foreground">{i.statusCategory === 'done' || rem == null ? '—' : nf(rem / 3600, ' h')}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** " até 11/12": até que dia as horas foram lidas do Jira, como o servidor diz no critério "Horas lançadas". */
export function readUntil(data: Pick<CockpitData, 'criterios'>): string {
  const detalhe = data.criterios?.find((c) => c.id === 'horas')?.detalhe ?? '';
  const m = / h esperadas ((?:até|de) [^,]+),/.exec(detalhe);
  return m ? ` ${m[1]}` : '';
}

export function PeopleMetrics({ squadId, jiraDomain }: { squadId: string; jiraDomain?: string | null }) {
  const cockpit = useJiraReport<CockpitData>(squadId ? `${squadId}|cockpit` : null, () => cockpitApi.get(squadId));
  const issues = useSquadStore((s) => (s.activeSquadId === squadId ? s.issuesSnapshot : []));
  const [filter, setFilter] = useState<PeopleFilter>('todos');
  const [open, setOpen] = useState<string | null>(null);
  const data = cockpit.data;
  const people = useMemo(() => filterPeople(data?.pessoas ?? [], filter), [data, filter]);

  let body: React.ReactNode;
  if (cockpit.loading && !data) {
    body = <p className="text-sm text-muted-foreground">Carregando as pessoas da sprint…</p>;
  } else if (cockpit.error && !data) {
    body = <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar as pessoas agora. Tente de novo em instantes.</p>;
  } else if (!data?.lideranca) {
    body = <p className="text-sm text-muted-foreground">{leadershipOnlyView("a visão pessoa a pessoa")} Os seus itens estão em &quot;O que está comigo?&quot;.</p>;
  } else if ((data.pessoas ?? []).length === 0) {
    body = <p className="text-sm text-muted-foreground">Sem dado: a squad ainda não tem pessoas que lançam horas cadastradas com papel. Cadastre o time em Pessoas.</p>;
  } else {
    const lidas = people.some((p) => p.horasEsperadas !== null);
    const periodo = readUntil(data);
    const logged = people.reduce((a, p) => a + (p.horasLancadas ?? 0), 0);
    const expected = people.reduce((a, p) => a + (p.horasEsperadas ?? 0), 0);
    const over = people.filter((p) => (p.cargaPercentual ?? 0) > 120).length;
    body = (
      <>
        <p className="mb-3 text-[13px] text-muted-foreground">
          {people.length} {people.length === 1 ? 'pessoa' : 'pessoas'} · {lidas ? `${nf(logged, ' h')} lançadas de ${nf(expected, ' h')} esperadas${periodo}` : 'as horas da sprint ainda não foram lidas do Jira'}
          {over > 0 && <> · <span className="font-semibold text-amber-700 dark:text-amber-400">{over} acima de 120% de carga</span></>}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[13px] text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold">Pessoa</th>
                <th scope="col" className="py-2 pr-3 font-semibold">Papel</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Lançadas</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Esperadas</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Concluídos</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Em andamento</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">A fazer</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Restante</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Carga do que resta</th>
                <th scope="col" className="py-2 font-semibold">Sinal</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const id = p.contaId ?? p.nome;
                const isOpen = open === id;
                return (
                  <Fragment key={id}>
                    <tr className="border-b border-border/60">
                      <th scope="row" className="py-2 pr-3 font-medium text-foreground">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpen(isOpen ? null : id)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {isOpen ? <ChevronDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
                          {p.nome}
                        </button>
                      </th>
                      <td className="py-2 pr-3 text-muted-foreground">{p.papel ?? '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{nf(p.horasLancadas, ' h')}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{nf(p.horasEsperadas, ' h')}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.itensConcluidos ?? '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.emAndamento}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.itensAFazer ?? '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{nf(p.horasRestantes, ' h')}</td>
                      <td className={cn('py-2 pr-3 text-right tabular-nums', loadTone(p.cargaPercentual))}>{nf(p.cargaPercentual, '%')}</td>
                      <td className="py-2 text-muted-foreground">{p.sinal ?? '—'}</td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b border-border/60 bg-muted/30">
                        <td colSpan={10} className="px-3 py-2">
                          <PersonItems items={itemsOf(p, issues, data.sprintId)} jiraDomain={jiraDomain}
                            remaining={uniqueSeconds(issues.filter((i) => !data.sprintId || i.sprintId === data.sprintId), 'remaining')} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {people.length === 0 && <p className="mt-2 text-[13px] text-muted-foreground">Ninguém com esse papel na sprint.</p>}
      </>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Como está cada pessoa">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-foreground">Pessoa a pessoa na sprint ativa</h3>
          <p className="text-[13px] text-muted-foreground">
            Horas lançadas contra as esperadas, itens por situação, o que resta e a carga do que resta nos dias que faltam. Clique na pessoa para ver os itens dela. Quem está com capacidade 0 em Pessoas › Capacidade está fora desta sprint e não entra.
          </p>
        </div>
        {data?.lideranca && (
          <div role="group" aria-label="Filtrar por papel" className="inline-flex w-fit gap-1 rounded-lg border border-border p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn('min-h-9 rounded-md px-3 text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  filter === f.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent/40')}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {body}
    </section>
  );
}
