'use client';

import React, { useState } from 'react';
import { Clock, CircleHelp, FilterX, Gauge, MapPin, Route, Target, User } from 'lucide-react';
import { DataTable, DataToolbar, LoadingSkeleton, type DataColumn } from '@/components/page';
import {
  AsideCard,
  EntryGuideModal,
  FilterPills,
  FirstTimeState,
  ListErrorState,
  LIST_TABLE_CLASS,
  LOCAL_TAB_FOOTER,
  NoSquadState,
  QuietEmpty,
  RitualBand,
  RitualEntry,
  RitualListCard,
  RoomActionsCell,
  RoomNameCell,
} from '@/components/rituals/RitualEntry';
import { ModalButton, SelectField, StatusChip } from '@/components/room-kit';
import { SOURCE_LABEL, SOURCE_TYPES, type PlanCounts, type ProgressFilter } from '@/lib/action-plan-origin';
import {
  FILTER_ALL,
  filterPlanRows,
  formatShortDate,
  planPath,
  visibilityLabel,
  type PlanLobbyRow,
  type PlanRowFilters,
  type TaskSummary,
} from '@/lib/action-plan';
import { shortCreated } from '@/lib/brainstorming-lobby';
import { FIVE_W_TWO_H_FIELDS } from './ActionPlanGuide';

export interface LatestPlan {
  row: PlanLobbyRow;
  /** Contagem por status lida das ações desse plano; `null` enquanto carrega ou se a leitura falhou. */
  summary: TaskSummary | null;
  /** Contagens que o servidor já manda na lista (total e concluídas); dispensam a leitura das ações. */
  counts?: PlanCounts | null;
}

export interface ActionPlanLobbyViewProps {
  /** Há uma squad ativa (sem ela não existe lista da squad; criar e entrar pelo ID seguem). */
  hasSquad: boolean;
  rows: PlanLobbyRow[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  latest: LatestPlan | null;
  isCreating?: boolean;
  onNew: () => void;
  onOpen: (id: string) => void;
  /** Janelas (novo plano) montadas pela página, dentro do mesmo esqueleto. */
  children?: React.ReactNode;
}

const FIELD_ICONS = {
  what: Target,
  why: CircleHelp,
  where: MapPin,
  when: Clock,
  who: User,
  how: Route,
  howMuch: Gauge,
} as const;

/** A ordem do cartão segue a do 5W2H: What, Why, Where, When, Who, How, How Much. */
const FIELD_ORDER = ['what', 'why', 'where', 'when', 'who', 'how', 'howMuch'] as const;

type ListTab = 'squad' | 'local';

const TIPS = [
  { title: 'Clareza acima de tudo', text: 'Um bom plano não deixa margem para dúvida. O 5W2H força o detalhamento essencial.', icon: Target },
  { title: 'Responsabilidade única', text: 'Cada ação tem um e só um dono (Who). Se é de todo mundo, não é de ninguém.', icon: User },
  { title: 'Prazos realistas', text: 'Defina datas (When) alcançáveis para manter a motivação e a credibilidade do time.', icon: Clock },
] as const;

const ORIGIN_OPTIONS = [
  { value: FILTER_ALL, label: 'Todas as origens' },
  ...SOURCE_TYPES.map((t) => ({ value: t, label: SOURCE_LABEL[t] })),
];

const PROGRESS_FILTERS: { id: ProgressFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'open', label: 'Com ações abertas' },
  { id: 'done', label: 'Concluídos' },
];

const STATUS_COUNTS: { key: 'todo' | 'doing' | 'done' | 'blocked'; label: string }[] = [
  { key: 'todo', label: 'A fazer' },
  { key: 'doing', label: 'Em andamento' },
  { key: 'done', label: 'Concluído' },
  { key: 'blocked', label: 'Impedido' },
];

/** Concluídas sobre o total do último plano: das contagens do servidor, ou das ações lidas (reserva do backend antigo). */
function progressOf(latest: LatestPlan): { done: number; total: number; pct: number } | null {
  if (latest.counts) return { done: latest.counts.done, total: latest.counts.total, pct: latest.counts.pct };
  if (latest.summary) return { done: latest.summary.done, total: latest.summary.total, pct: latest.summary.donePct };
  return null;
}

/**
 * Entrada do Plano de ação: o último plano, os da squad com busca, origem e andamento, os abertos neste navegador e
 * o andamento do último. As sete perguntas do 5W2H e as dicas ficam no Guia. A página busca os dados.
 */
export function ActionPlanLobbyView({ hasSquad, rows, loading, failed, onRetry, latest, isCreating, onNew, onOpen, children }: ActionPlanLobbyViewProps) {
  const [tab, setTab] = useState<ListTab>('squad');
  const [guideOpen, setGuideOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<PlanRowFilters['origin']>(FILTER_ALL);
  const [progress, setProgress] = useState<ProgressFilter>('all');
  const squadRows = rows.filter((r) => !r.local);
  const localRows = rows.filter((r) => r.local);
  const base = tab === 'local' ? localRows : squadRows;
  // Origem e contagens só existem num servidor que conhece a V78: sem elas a coluna e o filtro somem.
  const hasOrigin = rows.some((r) => r.sourceType !== undefined);
  const hasCounts = rows.some((r) => r.counts !== null);
  const filterOrigin = hasOrigin ? origin : FILTER_ALL;
  const filterProgress = hasCounts ? progress : 'all';
  const visible = filterPlanRows(base, query, tab === 'local' ? {} : { origin: filterOrigin, progress: filterProgress });
  const filtering = query.trim() !== '' || filterOrigin !== FILTER_ALL || filterProgress !== 'all';
  const clearFilters = () => {
    setQuery('');
    setOrigin(FILTER_ALL);
    setProgress('all');
  };

  const columns: DataColumn<PlanLobbyRow>[] = [
    {
      id: 'title',
      header: 'Nome',
      width: 'minmax(0,2.2fr)',
      primary: true,
      cell: (r) => (
        <RoomNameCell
          href={planPath(r.id)}
          title={r.title || 'Plano de ação'}
          sub={r.isPublic === null ? 'Neste navegador' : visibilityLabel(r.isPublic)}
          onOpen={() => onOpen(r.id)}
        />
      ),
    },
    ...(hasOrigin
      ? [
          {
            id: 'origin',
            header: 'Origem',
            width: 'minmax(0,1.2fr)',
            cell: (r: PlanLobbyRow) =>
              r.sourceType ? (
                <div className="flex min-w-0 flex-col items-start gap-0.5">
                  <StatusChip tone={r.sourceType === 'MANUAL' ? 'neutral' : 'brand'}>{SOURCE_LABEL[r.sourceType]}</StatusChip>
                  {r.sourceType !== 'MANUAL' && r.sourceTitle?.trim() ? (
                    <span className="max-w-full truncate text-xs text-muted-foreground" title={r.sourceTitle}>{r.sourceTitle}</span>
                  ) : null}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              ),
          } satisfies DataColumn<PlanLobbyRow>,
        ]
      : []),
    ...(hasCounts
      ? [
          {
            id: 'progress',
            header: 'Ações concluídas',
            width: '150px',
            cell: (r: PlanLobbyRow) =>
              r.counts ? (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-sm tabular-nums text-foreground">{r.counts.done} de {r.counts.total}</span>
                  <div
                    role="progressbar"
                    aria-label={`Ações concluídas de ${r.title || 'o plano'}`}
                    aria-valuenow={r.counts.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${r.counts.pct}%` }} />
                  </div>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              ),
          } satisfies DataColumn<PlanLobbyRow>,
        ]
      : []),
    {
      id: 'created',
      header: 'Criado',
      width: '90px',
      cell: (r) => <span className="text-sm tabular-nums text-muted-foreground">{shortCreated(r.createdAt) || '—'}</span>,
    },
    {
      id: 'open',
      header: 'Ações',
      width: '90px',
      align: 'end',
      cell: (r) => (
        <RoomActionsCell label="Abrir" title={r.title || 'o plano'} onOpen={() => onOpen(r.id)} />
      ),
    },
  ];

  const last = latest ? progressOf(latest) : null;
  const body = tab === 'squad' && !hasSquad ? (
    <NoSquadState what="os planos" />
  ) : tab === 'squad' && loading && squadRows.length === 0 ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando os planos da squad" className="px-5 pb-5 pt-4" />
  ) : tab === 'squad' && failed ? (
    <ListErrorState what="os planos" onRetry={onRetry} />
  ) : base.length === 0 ? (
    tab === 'squad' ? (
      <FirstTimeState ritual="action-plan" title="Nenhum plano ainda" description="Os planos da squad aparecem aqui. Crie o primeiro, ou traga o resultado de um brainstorming ou de uma retro." createLabel="Novo plano" onCreate={onNew} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
    ) : (
      <QuietEmpty>Nenhum plano aberto aqui fora da lista da squad.</QuietEmpty>
    )
  ) : (
    <DataTable
      ariaLabel="Planos da squad"
      columns={columns}
      rows={visible}
      getRowId={(r) => r.id}
      stackBelow="md"
      stickyHeader={false}
      className={LIST_TABLE_CLASS}
      empty={
        <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-10 text-center">
          <p className="m-0 text-sm text-muted-foreground">Nenhum plano neste filtro</p>
          {filtering && (
            <ModalButton className="gap-2" onClick={clearFilters}>
              <FilterX className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Limpar filtros
            </ModalButton>
          )}
        </div>
      }
    />
  );

  return (
    <RitualEntry
      ritual="action-plan"
      phrase="Decisões que viram ações com responsável e prazo (5W2H)."
      createLabel="Novo plano"
      onCreate={onNew}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={onOpen}
      band={
        <RitualBand
          loading={loading}
          data={latest && {
            label: 'Último plano',
            live: false,
            title: latest.row.title,
            detail: [last ? `${last.done} de ${last.total} concluídas` : '', formatShortDate(latest.row.createdAt) ? `criado em ${formatShortDate(latest.row.createdAt)}` : ''].filter(Boolean).join(' · '),
            action: { label: 'Abrir', onClick: () => onOpen(latest.row.id) },
          }}
        />
      }
      list={
        <RitualListCard<ListTab>
          label="Lista de planos"
          tabs={[{ id: 'squad', label: 'Da squad' }, { id: 'local', label: 'Abertos neste navegador', count: localRows.length }]}
          tab={tab}
          onTab={(id) => { setTab(id); clearFilters(); }}
          toolbar={base.length > 0 && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome' }}
              filters={tab === 'squad' ? (
                <>
                  {hasCounts && (
                    <FilterPills
                      label="Filtrar por andamento"
                      filters={PROGRESS_FILTERS.map((f) => ({ ...f, count: filterPlanRows(squadRows, '', { origin: filterOrigin, progress: f.id }).length }))}
                      value={filterProgress}
                      onChange={setProgress}
                    />
                  )}
                  {hasOrigin && (
                    <SelectField
                      aria-label="Filtrar por origem"
                      value={filterOrigin ?? FILTER_ALL}
                      onChange={(v) => setOrigin(v as PlanRowFilters['origin'])}
                      options={ORIGIN_OPTIONS}
                      className="h-[38px] w-full sm:w-[190px] max-sm:h-11"
                    />
                  )}
                </>
              ) : undefined}
            />
          )}
          footer={tab === 'local' ? LOCAL_TAB_FOOTER : base.length > 0 ? `${visible.length} de ${base.length} na lista.` : undefined}
        >
          {body}
        </RitualListCard>
      }
      aside={latest && last && (
        <AsideCard title="Andamento" label="Andamento do último plano" hint={latest.row.title}>
          <div className="flex items-baseline gap-2">
            <strong className="text-[28px] font-bold leading-none tabular-nums">{last.done} de {last.total}</strong>
            <span className="text-[13px] text-muted-foreground">ações concluídas</span>
          </div>
          <div role="progressbar" aria-label="Ações concluídas" aria-valuenow={last.pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${last.pct}%` }} />
          </div>
          <dl className="m-0 flex flex-col gap-2">
            {(latest.summary ? STATUS_COUNTS.map((s) => ({ label: s.label, n: latest.summary![s.key] })) : [{ label: 'Abertas', n: last.total - last.done }]).map((s) => (
              <div key={s.label} className="flex items-center justify-between rounded-[10px] border border-border px-3 py-2 text-[13px]">
                <dt>{s.label}</dt>
                <dd className="m-0 font-bold tabular-nums">{s.n}</dd>
              </div>
            ))}
          </dl>
        </AsideCard>
      )}
    >
      <EntryGuideModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        ritual="action-plan"
        howTitle="Como funciona: as 7 perguntas do 5W2H"
        how={FIELD_ORDER.map((key) => {
          const field = FIVE_W_TWO_H_FIELDS.find((f) => f.key === key)!;
          return { icon: FIELD_ICONS[key], title: field.title, text: field.desc };
        })}
        tips={TIPS}
      />
      {children}
    </RitualEntry>
  );
}
