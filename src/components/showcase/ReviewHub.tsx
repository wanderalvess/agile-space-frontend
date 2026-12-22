'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { DataTable, DataToolbar, LoadingSkeleton, type DataColumn } from '@/components/page';
import {
  AsideCard,
  FilterPills,
  FirstTimeState,
  ListErrorState,
  LIST_TABLE_CLASS,
  NoSquadState,
  QuietEmpty,
  RitualBand,
  RitualEntry,
  RitualListCard,
  RoomActionsCell,
  RoomNameCell,
} from '@/components/rituals/RitualEntry';
import { FOCUS_RING, StatusChip, BRAND_TEXT } from '@/components/room-kit';
import { shortCreated } from '@/lib/brainstorming-lobby';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { parseServerDate } from '@/lib/server-time';
import { showcaseApi } from '@/app/showcase/api';
import { ReviewGuide } from './ReviewGuide';
import type { ShowcaseSession } from './types';
import {
  HISTORY_FILTERS,
  HUB_CHECKLIST,
  decisionCounts,
  filterHistory,
  hubTotals,
  hubTotalsText,
  normalizeChecklist,
  normalizeReviewStatus,
  reviewStatusLabel,
  sessionActionLabel,
  sessionApprovalRate,
  sessionHref,
  sprintCaption,
  type HistoryStatusFilter,
  type ReviewStatus,
} from './review-room-logic';

export type HubState = 'loading' | 'ready' | 'error' | 'no-squad';

export interface ReviewHubProps {
  sessions: ShowcaseSession[];
  state: HubState;
  onRetry: () => void;
  onNewSession: () => void;
  isCreating: boolean;
  /** Janela (nova Review) montada pela página. */
  children?: React.ReactNode;
}

function statusTone(status: ReviewStatus) {
  return status === 'finished' ? 'success' : status === 'active' ? 'brand' : 'neutral';
}

/** Anel e números do "Métricas de aceite". */
function MetricsCard({ sessions }: { sessions: ShowcaseSession[] }) {
  const t = useMemo(() => hubTotals(sessions), [sessions]);
  return (
    <AsideCard title="Métricas de aceite" hint="do PO">
      <div className="flex items-center gap-5 py-1">
        <div className="relative h-20 w-20 shrink-0" role="img" aria-label={`Taxa de aceite: ${t.acceptanceRate}%`}>
          <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3.5" className="stroke-muted" />
            <circle
              cx="18"
              cy="18"
              r="15.9155"
              fill="none"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={`${t.acceptanceRate}, 100`}
              className="stroke-primary transition-[stroke-dasharray] duration-slow motion-reduce:transition-none [.theme-totvs:not(.dark)_&]:stroke-foreground"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-base font-bold leading-none tabular-nums">{t.acceptanceRate}%</span>
            <span className="mt-0.5 text-xs text-muted-foreground">aceite</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="text-2xl font-bold leading-none tabular-nums">
            {t.sessions} <span className="text-sm font-semibold text-muted-foreground">{t.sessions === 1 ? 'Review' : 'Reviews'}</span>
          </div>
          <p className="m-0 text-xs text-muted-foreground">{hubTotalsText(t)}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-muted-foreground">Cards prontos</span>
          <span className={cn('font-bold tabular-nums', BRAND_TEXT)}>{t.readyRate}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Cards prontos: ${t.readyRate}%`}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-slow motion-reduce:transition-none" style={{ width: `${t.readyRate}%` }} />
        </div>
      </div>
    </AsideCard>
  );
}

/** Contagem do aceite na faixa, com a barra por decisão. */
function DecisionSummary({ session }: { session: ShowcaseSession }) {
  const c = decisionCounts(session.tasks || []);
  if (c.total === 0) return <span>{sprintCaption(session)} · nenhuma tarefa importada</span>;
  const segments = [
    { label: 'Aprovados', n: c.approved, bar: 'bg-emerald-500', text: c.approved === 1 ? 'aprovado' : 'aprovados' },
    { label: 'Ajustes', n: c.adjustment, bar: 'bg-amber-500', text: c.adjustment === 1 ? 'ajuste' : 'ajustes' },
    { label: 'Rejeitados', n: c.rejected, bar: 'bg-red-500', text: c.rejected === 1 ? 'rejeitado' : 'rejeitados' },
    { label: 'Pendentes', n: c.pending, bar: 'bg-muted-foreground/30', text: c.pending === 1 ? 'pendente' : 'pendentes' },
  ];
  return (
    <span className="flex w-full max-w-md flex-col gap-1.5">
      <span>{sprintCaption(session)} · {segments.map((s) => `${s.n} ${s.text}`).join(' · ')}</span>
      <span className="flex h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={segments.map((s) => `${s.label}: ${s.n}`).join(', ')}>
        {segments.map((s) => <span key={s.label} className={s.bar} style={{ width: `${(s.n / c.total) * 100}%` }} />)}
      </span>
    </span>
  );
}

/** Passo a passo: marcas gravadas na última Review, valem para quem entrar. */
function ChecklistCard({ last }: { last: ShowcaseSession | null }) {
  const { toast } = useToast();
  const serverChecklist = useMemo(() => normalizeChecklist(last?.readinessChecklist), [last?.readinessChecklist]);
  // Marcação otimista: a lista vem de uma carga única, então sem estado local o checkbox não mudava na tela.
  const [local, setLocal] = useState<boolean[] | null>(null);
  const checklist = local ?? serverChecklist;
  const sessionId = last?.id;

  useEffect(() => { setLocal(null); }, [sessionId]);

  const toggle = async (index: number) => {
    if (!sessionId) return;
    const previous = checklist;
    const updated = [...checklist];
    updated[index] = !updated[index];
    setLocal(updated);
    try {
      // Busca a Review atual e grava só o checklist por cima dela: a cópia da lista pode estar velha
      // e regravá-la inteira desfaria decisões e edições feitas na sala depois da carga.
      const latest = await showcaseApi.getSession(sessionId);
      if (!latest) throw new Error('Review não encontrada');
      await showcaseApi.saveSession({ ...latest, readinessChecklist: updated });
    } catch (e) {
      console.error('Error saving checklist state', e);
      setLocal(previous);
      toast({ title: 'Não foi possível salvar o checklist', description: 'Tente de novo.', variant: 'destructive' });
    }
  };

  return (
    <AsideCard title="Passo a passo" hint={last?.name ?? 'Review sem slides'}>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {HUB_CHECKLIST.map((item, i) => {
          const done = !!checklist[i];
          return (
            <li key={item}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                disabled={!sessionId}
                onClick={() => toggle(i)}
                className={cn('flex min-h-10 w-full items-start gap-3 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-accent/40 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent max-sm:min-h-11', FOCUS_RING)}
              >
                <span aria-hidden="true" className={cn('mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border-2 transition-colors', done ? 'border-primary bg-primary text-primary-foreground [.theme-totvs:not(.dark)_&]:text-foreground' : 'border-border')}>
                  {done && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className={cn('text-[13px] leading-snug', done ? 'text-muted-foreground line-through' : 'text-foreground')}>{item}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="m-0 border-t border-border pt-3 text-xs text-muted-foreground">
        {sessionId ? 'Marque cada etapa ao concluir; vale para quem entrar na Review.' : 'Crie a primeira Review para marcar as etapas.'}
      </p>
    </AsideCard>
  );
}

/** Entrada da Review (/showcase): faixa, lista da squad com busca e filtro, métricas de aceite e passo a passo. */
export function ReviewHub({ sessions, state, onRetry, onNewSession, isCreating, children }: ReviewHubProps) {
  const router = useRouter();
  const [guideOpen, setGuideOpen] = useState(false);
  const [filter, setFilter] = useState<HistoryStatusFilter>('all');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => filterHistory(sessions, filter, query), [sessions, filter, query]);
  const statusOf = (s: ShowcaseSession) => normalizeReviewStatus(s.status, s.updatedAt);
  const last = sessions[0] ?? null;
  const live = sessions.find((s) => statusOf(s) === 'active');
  const bandSession = live ?? last;
  const open = (s: ShowcaseSession) => router.push(sessionHref(s.id, statusOf(s)));

  const columns: DataColumn<ShowcaseSession>[] = [
    { id: 'name', header: 'Nome', primary: true, width: 'minmax(0,2fr)', cell: (s) => <RoomNameCell href={sessionHref(s.id, statusOf(s))} title={s.name} sub={sprintCaption(s)} onOpen={() => open(s)} /> },
    { id: 'status', header: 'Situação', width: '130px', cell: (s) => <StatusChip tone={statusTone(statusOf(s))} dot={statusOf(s) === 'active'} className="self-start">{reviewStatusLabel(statusOf(s))}</StatusChip> },
    {
      id: 'rate',
      header: 'Aceite',
      width: '100px',
      cell: (s) => {
        const tasks = s.tasks || [];
        const rate = sessionApprovalRate(tasks);
        return (
          <span className="flex flex-col text-sm tabular-nums">
            {rate === null ? <span className="text-muted-foreground">—</span> : <span className="font-semibold text-emerald-700 dark:text-emerald-300">{rate}% OK</span>}
            <span className="text-xs text-muted-foreground">{tasks.length} {tasks.length === 1 ? 'card' : 'cards'}</span>
          </span>
        );
      },
    },
    { id: 'created', header: 'Criada', width: '110px', cell: (s) => <span className="text-sm text-muted-foreground">{shortCreated(parseServerDate(s.createdAt)?.toISOString() ?? '') || '—'}</span> },
    { id: 'actions', header: 'Ações', width: '130px', align: 'end', cell: (s) => <RoomActionsCell label={sessionActionLabel(statusOf(s))} title={s.name} onOpen={() => open(s)} /> },
  ];

  const body = state === 'loading' ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando as Reviews" className="px-5 pb-5 pt-4" />
  ) : state === 'no-squad' ? (
    <NoSquadState what="as Reviews" />
  ) : state === 'error' ? (
    <ListErrorState what="as Reviews" onRetry={onRetry} />
  ) : sessions.length === 0 ? (
    <FirstTimeState ritual="showcase" title="Nenhuma Review ainda" description="A primeira Review da squad aparece aqui, com o resumo das aprovações." createLabel="Nova Review" onCreate={onNewSession} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
  ) : (
    <DataTable ariaLabel="Reviews da squad" columns={columns} rows={rows} getRowId={(s) => s.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhuma Review com esse filtro.</QuietEmpty>} />
  );

  return (
    <RitualEntry
      ritual="showcase"
      phrase="Entregas com evidências e o aceite do PO na hora."
      createLabel="Nova Review"
      onCreate={onNewSession}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={(id) => router.push(`/showcase/${encodeURIComponent(id)}`)}
      band={
        <RitualBand
          loading={state === 'loading'}
          data={state === 'ready' && bandSession ? {
            label: live ? 'Ao vivo agora' : 'Última Review',
            live: !!live,
            title: bandSession.name,
            detail: <DecisionSummary session={bandSession} />,
            action: { label: live ? 'Entrar na sala' : sessionActionLabel(statusOf(bandSession)), onClick: () => open(bandSession) },
          } : null}
        />
      }
      list={
        <RitualListCard
          label="Lista de Reviews"
          tabs={[{ id: 'squad', label: 'Da squad' }]}
          tab="squad"
          onTab={() => {}}
          toolbar={state === 'ready' && sessions.length > 0 && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome ou sprint' }}
              filters={<FilterPills filters={HISTORY_FILTERS.map((f) => ({ ...f, count: filterHistory(sessions, f.id, '').length }))} value={filter} onChange={setFilter} />}
            />
          )}
          footer={state === 'ready' && sessions.length > 0 ? `${rows.length} de ${sessions.length} na lista.` : undefined}
        >
          {body}
        </RitualListCard>
      }
      aside={state === 'ready' && (
        <>
          <MetricsCard sessions={sessions} />
          <ChecklistCard last={last} />
        </>
      )}
    >
      <ReviewGuide open={guideOpen} onOpenChange={setGuideOpen} />
      {children}
    </RitualEntry>
  );
}
