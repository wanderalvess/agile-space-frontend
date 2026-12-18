'use client';

/**
 * "O que está fora do normal na sprint?": itens do Jira com dado faltando ou parados além do normal (sem estimativa,
 * sem responsável, horas acima do estimado...). A liderança filtra, escolhe os itens e avisa o responsável com um
 * comentário no Jira. O envio é em dois passos: a prévia mostra o texto exato de cada comentário e quem será pulado;
 * só um segundo clique, de confirmação, envia de verdade.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { LEADERSHIP_ONLY, discrepanciasApi } from '@/app/squad/discrepancias-api';
import Link from 'next/link';
import { MINHAS_SQUADS_HREF } from '@/lib/squad-link';
import { squadAvisosHref } from '@/lib/squad-link';
import { PAGE_CARD } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import {
  MAX_NOTIFY, NO_FILTERS, NO_RESPONSIBLE, distinct, filterItems, formatNotifiedAt, jiraIssueUrl, outcomeLabel,
  type DiscrepancyFilters, type DiscrepancyItem, type DiscrepancyReport, type NotifyPreviewItem, type NotifyResultItem,
} from '@/lib/discrepancias';
import { cn } from '@/lib/utils';

const BUTTON =
  'inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const SECONDARY = `${BUTTON} border border-border text-foreground hover:bg-accent`;
const SELECT =
  'h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11';

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading-preview' }
  | { kind: 'preview'; tipo: string; chaves: string[]; items: NotifyPreviewItem[] }
  | { kind: 'sending'; tipo: string; chaves: string[]; items: NotifyPreviewItem[] }
  | { kind: 'done'; items: NotifyResultItem[] }
  | { kind: 'failed'; message: string; back: Phase };

function Message({ children, alert }: { children: React.ReactNode; alert?: boolean }) {
  return (
    <p role={alert ? 'alert' : undefined} className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[13px] font-semibold text-muted-foreground">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={SELECT}>
        {children}
      </select>
    </label>
  );
}

function PreviewPanel({
  phase, onBack, onConfirm, panelRef,
}: {
  phase: Extract<Phase, { kind: 'preview' | 'sending' }>;
  onBack: () => void;
  onConfirm: () => void;
  panelRef: React.RefObject<HTMLElement | null>;
}) {
  const toSend = phase.items.filter((i) => !i.seraPulada).length;
  const skipped = phase.items.length - toSend;
  const sending = phase.kind === 'sending';
  return (
    <section ref={panelRef} tabIndex={-1} aria-label="Prévia dos avisos no Jira" className="mt-4 rounded-xl border border-primary/40 bg-accent/30 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <h4 className="text-base font-bold text-foreground">Prévia: nada foi enviado ainda</h4>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Cada item abaixo receberia o comentário exato mostrado. {toSend} {toSend === 1 ? 'será enviado' : 'serão enviados'}
        {skipped > 0 ? ` e ${skipped} ${skipped === 1 ? 'será pulado' : 'serão pulados'}` : ''}.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {phase.items.map((p) => (
          <li key={p.chave} className="rounded-lg border border-border bg-background p-3">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-bold text-foreground">{p.chave}</span>
              <span className="text-muted-foreground">{p.responsavelNome ? `para ${p.responsavelNome}` : 'sem responsável'}</span>
              <span className={cn('font-semibold', p.seraPulada ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400')}>
                {p.seraPulada ? 'Será pulada' : 'Será enviada'}
              </span>
            </p>
            {p.seraPulada && p.motivo && <p className="mt-1 text-[13px] text-foreground">Motivo: {p.motivo}</p>}
            {p.jaNotificadoEm && <p className="mt-1 text-[13px] text-muted-foreground">Já notificada em {formatNotifiedAt(p.jaNotificadoEm)}.</p>}
            <blockquote className="mt-2 whitespace-pre-wrap break-words border-l-2 border-border pl-3 text-[13px] text-foreground">{p.texto}</blockquote>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} disabled={sending || toSend === 0} className={PRIMARY}>
          {sending ? 'Enviando…' : `Confirmar e enviar ${toSend} ${toSend === 1 ? 'comentário' : 'comentários'}`}
        </button>
        <button type="button" onClick={onBack} disabled={sending} className={SECONDARY}>Voltar e ajustar a seleção</button>
      </div>
      {toSend === 0 && <p className="mt-2 text-[13px] text-muted-foreground">Todos os itens seriam pulados, então não há o que enviar.</p>}
    </section>
  );
}

function ResultPanel({ items, onClose, panelRef }: { items: NotifyResultItem[]; onClose: () => void; panelRef: React.RefObject<HTMLElement | null> }) {
  const count = (r: string) => items.filter((i) => i.resultado === r).length;
  return (
    <section ref={panelRef} tabIndex={-1} aria-label="Resultado do envio" className="mt-4 rounded-xl border border-border bg-accent/30 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <h4 className="text-base font-bold text-foreground">Resultado do envio</h4>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {count('NOTIFICADA')} notificadas, {count('PULADA')} puladas, {count('ERRO')} com erro.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((r) => (
          <li key={r.chave} className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-bold text-foreground">{r.chave}</span>
            <span className={cn('font-semibold', r.resultado === 'NOTIFICADA' ? 'text-emerald-700 dark:text-emerald-400' : r.resultado === 'ERRO' ? 'text-destructive' : 'text-amber-700 dark:text-amber-400')}>
              {outcomeLabel(r.resultado)}
            </span>
            {r.mensagem && <span className="min-w-0 break-words text-muted-foreground">{r.mensagem}</span>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClose} className={cn(SECONDARY, 'mt-3')}>Fechar</button>
    </section>
  );
}

export function Discrepancies({ squadId, jiraDomain }: { squadId: string; jiraDomain?: string | null }) {
  const params = useSearchParams();
  const urlTipo = params?.get('tipo') ?? '';
  const state = useJiraReport<DiscrepancyReport>(squadId ? `${squadId}|discrepancias` : null, () => discrepanciasApi.list(squadId));
  const [filters, setFilters] = useState<DiscrepancyFilters>({ ...NO_FILTERS, tipo: urlTipo });
  const [selected, setSelected] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const panelRef = useRef<HTMLElement | null>(null);

  // O link de outra tela (?tipo=) muda o filtro mesmo com a pergunta já aberta.
  const [seenTipo, setSeenTipo] = useState(urlTipo);
  if (seenTipo !== urlTipo) {
    setSeenTipo(urlTipo);
    setFilters((f) => ({ ...f, tipo: urlTipo }));
    setSelected([]);
  }

  useEffect(() => {
    if (phase.kind === 'preview' || phase.kind === 'done') panelRef.current?.focus();
  }, [phase.kind]);

  const data = state.data;
  const items = useMemo(() => data?.itens ?? [], [data]);
  const visible = useMemo(() => filterItems(items, filters), [items, filters]);
  const titleOf = (tipo: string) => data?.resumo.find((r) => r.tipo === tipo)?.titulo ?? tipo;
  const responsaveis = useMemo(() => distinct(items.map((i) => i.responsavelNome)), [items]);
  const statuses = useMemo(() => distinct(items.map((i) => i.status)), [items]);
  const hasUnassigned = items.some((i) => !i.responsavelNome);

  // O servidor recebe um tipo por chamada: a seleção fica no tipo do primeiro item escolhido.
  const selectedTipo = selected.length ? items.find((i) => i.chave === selected[0])?.tipo ?? '' : '';
  const busy = phase.kind === 'loading-preview' || phase.kind === 'preview' || phase.kind === 'sending';
  const setFilter = (patch: Partial<DiscrepancyFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setSelected([]);
  };

  const toggle = (chave: string) =>
    setSelected((s) => (s.includes(chave) ? s.filter((c) => c !== chave) : s.length >= MAX_NOTIFY ? s : [...s, chave]));
  const selectable = (i: DiscrepancyItem) => !selectedTipo || i.tipo === selectedTipo;
  const selectAll = () => {
    const tipo = selectedTipo || visible[0]?.tipo;
    setSelected(visible.filter((i) => i.tipo === tipo).slice(0, MAX_NOTIFY).map((i) => i.chave));
  };

  async function openPreview() {
    const chaves = selected;
    const tipo = selectedTipo;
    setPhase({ kind: 'loading-preview' });
    try {
      const preview = await discrepanciasApi.preview(squadId, chaves, tipo);
      setPhase({ kind: 'preview', tipo, chaves, items: preview });
    } catch (e) {
      setPhase({ kind: 'failed', message: (e as Error)?.message || 'Não foi possível montar a prévia.', back: { kind: 'idle' } });
    }
  }

  async function confirmSend() {
    if (phase.kind !== 'preview') return;
    const current = phase;
    setPhase({ ...current, kind: 'sending' });
    try {
      // Só as chaves que a prévia mostrou como "será enviada": o que foi pulado na prévia não vai de novo.
      const chaves = current.items.filter((i) => !i.seraPulada).map((i) => i.chave);
      const result = await discrepanciasApi.send(squadId, chaves, current.tipo);
      setPhase({ kind: 'done', items: result });
      setSelected([]);
      state.reload();
    } catch (e) {
      setPhase({ kind: 'failed', message: (e as Error)?.message || 'Não foi possível enviar os avisos.', back: current });
    }
  }

  let body: React.ReactNode;
  if (state.loading && !data) {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando o que está fora do normal…</p>;
  } else if (state.error && !data) {
    const leadershipOnly = state.error === LEADERSHIP_ONLY;
    body = leadershipOnly ? (
      <Message>{LEADERSHIP_ONLY}</Message>
    ) : (
      <div className="flex flex-wrap items-center gap-3">
        <Message alert>Não foi possível carregar o que está fora do normal agora. Tente de novo em instantes.</Message>
        <button type="button" onClick={state.reload} className={SECONDARY}>Tentar de novo</button>
      </div>
    );
  } else if (!data || data.itens.length === 0) {
    body = <Message>Nada fora do normal agora.{data?.sprintNome ? ` A sprint ${data.sprintNome} está com os dados em ordem.` : ''}</Message>;
  } else {
    const allSelected = visible.length > 0 && selected.length > 0 && visible.filter((i) => i.tipo === selectedTipo).every((i) => selected.includes(i.chave));
    body = (
      <>
        <ul aria-label="Resumo por tipo" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.resumo.map((r) => {
            const active = filters.tipo === r.tipo;
            return (
              <li key={r.tipo} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter({ tipo: active ? '' : r.tipo })}
                  className={cn(
                    'flex h-full w-full min-w-0 flex-col gap-1 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'border-primary bg-accent/50' : 'border-border hover:bg-accent/30',
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-foreground">{r.titulo}</span>
                    <span className="text-lg font-bold tabular-nums text-foreground">{r.quantidade}</span>
                  </span>
                  <span className="text-[13px] text-muted-foreground">{r.descricao}</span>
                  {active && <span className="text-[13px] font-semibold text-primary [.theme-totvs:not(.dark)_&]:text-foreground">Filtro ativo</span>}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <FilterSelect label="Tipo" value={filters.tipo} onChange={(v) => setFilter({ tipo: v })}>
            <option value="">Todos os tipos</option>
            {data.resumo.map((r) => <option key={r.tipo} value={r.tipo}>{r.titulo}</option>)}
          </FilterSelect>
          <FilterSelect label="Responsável" value={filters.responsavel} onChange={(v) => setFilter({ responsavel: v })}>
            <option value="">Todos</option>
            {hasUnassigned && <option value={NO_RESPONSIBLE}>Sem responsável</option>}
            {responsaveis.map((n) => <option key={n} value={n}>{n}</option>)}
          </FilterSelect>
          <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter({ status: v })}>
            <option value="">Todos</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </FilterSelect>
          {(filters.tipo || filters.responsavel || filters.status) && (
            <button type="button" onClick={() => setFilter({ ...NO_FILTERS })} className={SECONDARY}>Limpar filtros</button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={allSelected ? () => setSelected([]) : selectAll} disabled={visible.length === 0 || busy} className={SECONDARY}>
            {allSelected ? 'Limpar seleção' : 'Selecionar os itens da lista'}
          </button>
          <button type="button" onClick={openPreview} disabled={selected.length === 0 || busy} className={PRIMARY}>
            {phase.kind === 'loading-preview' ? 'Montando a prévia…' : `Notificar no Jira${selected.length ? ` (${selected.length})` : ''}`}
          </button>
          <p aria-live="polite" className="text-[13px] text-muted-foreground">
            {selected.length === 0
              ? 'Escolha os itens para avisar o responsável. Nada é enviado sem a prévia e a sua confirmação.'
              : `${selected.length} ${selected.length === 1 ? 'item escolhido' : 'itens escolhidos'}, todos do tipo ${titleOf(selectedTipo)}.`}
            {selected.length >= MAX_NOTIFY && ` Limite de ${MAX_NOTIFY} itens por envio.`}
          </p>
        </div>

        {phase.kind === 'failed' && (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/50 p-3 text-sm text-foreground">
            <span className="min-w-0 break-words">{phase.message}</span>
            {phase.back.kind === 'preview' && (
              <button type="button" onClick={() => setPhase(phase.back)} className={SECONDARY}>Voltar à prévia</button>
            )}
            <button type="button" onClick={() => setPhase({ kind: 'idle' })} className={SECONDARY}>Fechar aviso</button>
          </div>
        )}
        {(phase.kind === 'preview' || phase.kind === 'sending') && (
          <PreviewPanel phase={phase} panelRef={panelRef} onBack={() => setPhase({ kind: 'idle' })} onConfirm={confirmSend} />
        )}
        {phase.kind === 'done' && <ResultPanel items={phase.items} panelRef={panelRef} onClose={() => setPhase({ kind: 'idle' })} />}

        {visible.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nenhum item com esses filtros. Limpe os filtros para ver a lista inteira.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <caption className="sr-only">Itens fora do normal na sprint</caption>
              <thead>
                <tr className="border-b border-border text-[13px] text-muted-foreground">
                  <th scope="col" className="w-10 py-2 pr-2 font-semibold"><span className="sr-only">Escolher</span></th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Tipo</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Responsável</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Detalhe</th>
                  <th scope="col" className="py-2 font-semibold">Já notificado em</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((i) => {
                  const url = jiraIssueUrl(jiraDomain, i.chave);
                  const checked = selected.includes(i.chave);
                  const blockedByType = !checked && !selectable(i);
                  const blockedByLimit = !checked && selected.length >= MAX_NOTIFY;
                  return (
                    <tr key={`${i.chave}|${i.tipo}`} className="border-b border-border/60 align-top last:border-0">
                      <td className="py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busy || blockedByType || blockedByLimit}
                          onChange={() => toggle(i.chave)}
                          aria-label={`Escolher ${i.chave}`}
                          title={blockedByType ? 'Um envio avisa um tipo por vez' : blockedByLimit ? `Limite de ${MAX_NOTIFY} itens por envio` : undefined}
                          className="h-5 w-5 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </td>
                      <th scope="row" className="min-w-0 break-words py-2 pr-3 font-medium text-foreground">
                        {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground">
                            {i.chave}<span className="sr-only"> (abre no Jira)</span>
                          </a>
                        ) : (
                          <span className="font-bold">{i.chave}</span>
                        )}
                        <span className="block font-normal text-muted-foreground">{i.titulo}</span>
                      </th>
                      <td className="py-2 pr-3 text-foreground">{titleOf(i.tipo)}</td>
                      <td className="py-2 pr-3 text-foreground">{i.responsavelNome ?? <span className="text-muted-foreground">Sem responsável</span>}</td>
                      <td className="py-2 pr-3 text-foreground">{i.status}</td>
                      <td className="min-w-0 break-words py-2 pr-3 text-muted-foreground">{i.detalhe}</td>
                      <td className="py-2 tabular-nums text-muted-foreground">{formatNotifiedAt(i.jaNotificadoEm)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="O que está fora do normal na sprint">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">O que está fora do normal na sprint</h3>
        <p className="text-[13px] text-muted-foreground">
          Itens do Jira com dado faltando ou parados além do normal. Escolha os itens, confira a prévia e avise o responsável com um comentário no Jira.
          {data?.sprintNome ? ` Sprint: ${data.sprintNome}.` : ''}
          {' '}Itens de gestão ("Horas de gestão", "Refinamento" e "Apoio - Diversos") não entram na lista.
        </p>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Aviso automático destes itens para a squad (Google Chat e sino da liderança):{' '}
        <Link href={squadAvisosHref(squadId)} className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Configurar em Avisos da squad
        </Link>
        . O que chega só para você fica em{' '}
        <Link href={MINHAS_SQUADS_HREF} className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Meu espaço › Notificações
        </Link>
        .
      </p>
      {body}
    </section>
  );
}
