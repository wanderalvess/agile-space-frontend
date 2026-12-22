'use client';

import React, { useMemo, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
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
import { ConfirmDialog, StatusChip } from '@/components/room-kit';
import {
  BRAINSTORM_LOBBY_FILTERS,
  createdPhrase,
  filterBrainstormRows,
  isLobbyRowFinished,
  isLobbyRowLive,
  lobbyRowFacilitator,
  lobbyStageLabel,
  shortCreated,
  type BrainstormLobbyFilter,
  type BrainstormLobbyRow,
} from '@/lib/brainstorming-lobby';
import { cn } from '@/lib/utils';
import { BRAIN_STAGES, normalizeStage } from './brainstorm-room-logic';
import { BRAIN_REFERENCE, BRAIN_TIPS } from './brainstorm-copy';

/** Contagens da última sessão (lidas do mural dela). */
export interface BrainstormLastDetail {
  ideas?: number;
  people?: number;
  groups?: number;
}

export type BrainstormLobbyState = 'loading' | 'ready' | 'error' | 'no-squad';

export interface BrainstormLobbyViewProps {
  state: BrainstormLobbyState;
  rows: BrainstormLobbyRow[];
  /** Contagens da sessão mais recente da squad; ausentes enquanto carregam ou se falharam. */
  lastDetail?: BrainstormLastDetail;
  currentUserId?: string;
  isCreating: boolean;
  onRetry: () => void;
  onNew: () => void;
  onJoin: (id: string) => void;
  onOpen: (id: string) => void;
  /** Apaga o mural no servidor (só o facilitador vê o botão). */
  onDelete: (row: BrainstormLobbyRow) => Promise<void>;
  /** Janelas (nova sessão) montadas pela página, dentro do mesmo esqueleto. */
  children?: React.ReactNode;
  now?: number;
}

type ListTab = 'squad' | 'local';

function StepList({ phase }: { phase: BrainstormLobbyRow['phase'] }) {
  const current = BRAIN_STAGES.findIndex((s) => s.id === normalizeStage(phase));
  return (
    <ol aria-label="Etapas" className="m-0 flex list-none flex-wrap gap-1.5 p-0 xl:flex-col xl:gap-2">
      {BRAIN_STAGES.map((stage, i) => {
        const done = i < current;
        const on = i === current;
        return (
          <li
            key={stage.id}
            aria-current={on ? 'step' : undefined}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold xl:h-10 xl:rounded-[10px] xl:text-[13px]',
              on ? 'border-primary/50 bg-primary/10 text-primary dark:bg-primary/15 [.theme-totvs:not(.dark)_&]:text-foreground' : done ? 'border-border text-foreground' : 'border-border text-muted-foreground'
            )}
          >
            {done && <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />}
            {stage.label}
            {on && <span className="ml-auto text-xs font-normal">agora</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Entrada do Brainstorming: a sessão ao vivo (ou a última), as da squad com busca, filtro e apagar (só o
 * facilitador), as abertas neste navegador e as etapas da sessão da faixa. A página só busca os dados.
 */
export function BrainstormLobbyView({
  state,
  rows,
  lastDetail,
  currentUserId,
  isCreating,
  onRetry,
  onNew,
  onJoin,
  onOpen,
  onDelete,
  children,
  now,
}: BrainstormLobbyViewProps) {
  const [filter, setFilter] = useState<BrainstormLobbyFilter>('all');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ListTab>('squad');
  const [guideOpen, setGuideOpen] = useState(false);
  const [toDelete, setToDelete] = useState<BrainstormLobbyRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const squadRows = useMemo(() => rows.filter((r) => !r.localOnly), [rows]);
  const localRows = useMemo(() => rows.filter((r) => r.localOnly), [rows]);
  const base = tab === 'local' ? localRows : squadRows;
  const visible = useMemo(() => filterBrainstormRows(base, tab === 'local' ? 'all' : filter, query), [base, tab, filter, query]);
  const last = squadRows[0];
  const live = squadRows.find((r) => isLobbyRowLive(r) && !isLobbyRowFinished(r));
  const bandRow = live ?? last;
  // As contagens lidas do mural são só da mais recente; nas outras valem as do histórico.
  const detail = bandRow && bandRow.id === last?.id ? lastDetail : undefined;
  const facilitates = (r: BrainstormLobbyRow) => !!currentUserId && lobbyRowFacilitator(r) === currentUserId;
  const plural = (n: number | undefined, one: string, many: string) => (n === undefined ? '' : `${n} ${n === 1 ? one : many}`);

  const columns: DataColumn<BrainstormLobbyRow>[] = [
    {
      id: 'title',
      header: 'Nome',
      primary: true,
      width: 'minmax(0,2fr)',
      cell: (r) => (
        <RoomNameCell
          href={`/brainstorming/${r.id}`}
          title={r.title}
          sub={r.localOnly ? 'aberta neste navegador' : facilitates(r) ? 'você facilita' : undefined}
          onOpen={() => onOpen(r.id)}
        />
      ),
    },
    {
      id: 'status',
      header: 'Situação',
      width: '120px',
      cell: (r) => (r.localOnly ? <span className="text-sm text-muted-foreground">—</span> : isLobbyRowFinished(r) ? <StatusChip tone="neutral" className="self-start">Encerrado</StatusChip> : <StatusChip tone={isLobbyRowLive(r) ? 'success' : 'brand'} className="self-start">Aberto</StatusChip>),
    },
    { id: 'stage', header: 'Etapa', width: '80px', cell: (r) => <span className="text-sm">{lobbyStageLabel(r.phase) || '—'}</span> },
    {
      id: 'ideas',
      header: 'Ideias e pessoas',
      width: '160px',
      cell: (r) => <span className="text-sm tabular-nums">{[plural(r.ideas, 'ideia', 'ideias'), plural(r.people, 'pessoa', 'pessoas')].filter(Boolean).join(' · ') || '—'}</span>,
    },
    { id: 'created', header: 'Criada', width: '90px', cell: (r) => <span className="text-sm text-muted-foreground">{shortCreated(r.createdAt, now)}</span> },
    {
      id: 'actions',
      header: 'Ações',
      width: '140px',
      align: 'end',
      cell: (r) => (
        <RoomActionsCell
          label={isLobbyRowLive(r) ? 'Retomar' : 'Abrir'}
          title={r.title}
          onOpen={() => onOpen(r.id)}
          deleteLabel={`Apagar ${r.title}`}
          onDelete={facilitates(r) ? () => setToDelete(r) : undefined}
        />
      ),
    },
  ];

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await onDelete(toDelete);
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const body = tab === 'squad' && state === 'no-squad' ? (
    <NoSquadState what="os brainstormings" />
  ) : tab === 'squad' && state === 'loading' ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando os brainstormings" className="px-5 pb-5 pt-4" />
  ) : tab === 'squad' && state === 'error' ? (
    <ListErrorState what="os brainstormings" onRetry={onRetry} />
  ) : base.length === 0 ? (
    tab === 'squad' ? (
      <FirstTimeState ritual="brainstorming" title="Nenhum brainstorming ainda" description="As sessões da squad aparecem aqui, com a etapa, as ideias e quem participou." createLabel="Novo brainstorming" onCreate={onNew} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
    ) : (
      <QuietEmpty>Nenhum brainstorming aberto aqui fora da lista da squad.</QuietEmpty>
    )
  ) : (
    <DataTable ariaLabel="Brainstormings" columns={columns} rows={visible} getRowId={(r) => r.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhum brainstorming neste filtro.</QuietEmpty>} />
  );
  const showBar = base.length > 0 && (tab === 'local' || state === 'ready');

  return (
    <RitualEntry
      ritual="brainstorming"
      phrase="Lançar, agrupar, votar e levar o que vencer para um plano."
      createLabel="Novo brainstorming"
      onCreate={onNew}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={onJoin}
      hideSquadControl={state === 'no-squad'}
      band={
        <RitualBand
          loading={state === 'loading'}
          data={state === 'ready' && bandRow ? {
            label: live ? 'Em andamento' : 'Última sessão',
            live: !!live,
            title: bandRow.title,
            detail: [
              `Etapa: ${lobbyStageLabel(bandRow.phase) || '—'}`,
              plural(detail?.ideas ?? bandRow.ideas, 'ideia', 'ideias'),
              plural(detail?.people ?? bandRow.people, 'pessoa', 'pessoas'),
              plural(detail?.groups, 'grupo', 'grupos'),
              isLobbyRowFinished(bandRow) ? 'encerrado' : '',
              `criada ${createdPhrase(bandRow.createdAt, now)}`,
              facilitates(bandRow) ? 'você facilita' : '',
            ].filter(Boolean).join(' · '),
            action: { label: live ? 'Retomar' : 'Abrir', onClick: () => onOpen(bandRow.id) },
          } : null}
        />
      }
      list={
        <RitualListCard<ListTab>
          label="Lista de brainstormings"
          tabs={[{ id: 'squad', label: 'Da squad' }, { id: 'local', label: 'Abertos neste navegador', count: localRows.length }]}
          tab={tab}
          onTab={(id) => { setTab(id); setFilter('all'); setQuery(''); }}
          toolbar={showBar && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome', ariaLabel: 'Buscar brainstorming por nome' }}
              filters={tab === 'local' ? undefined : (
                <FilterPills filters={BRAINSTORM_LOBBY_FILTERS.map((f) => ({ ...f, count: filterBrainstormRows(squadRows, f.id, '').length }))} value={filter} onChange={setFilter} />
              )}
            />
          )}
          footer={tab === 'local' ? LOCAL_TAB_FOOTER : showBar ? `${visible.length} de ${base.length} na lista. Apagar aparece só para quem facilita.` : undefined}
        >
          {body}
        </RitualListCard>
      }
      aside={state === 'ready' && bandRow && (
        <AsideCard title="Etapas" label="Etapas da sessão" hint={bandRow.title}>
          <StepList phase={bandRow.phase} />
        </AsideCard>
      )}
    >
      <EntryGuideModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        ritual="brainstorming"
        how={BRAIN_REFERENCE.map((i) => ({ icon: i.icon, title: i.title, text: i.description }))}
        tips={BRAIN_TIPS.map((i) => ({ icon: i.icon, title: i.title, text: i.description }))}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(next) => { if (!next && !deleting) setToDelete(null); }}
        tone="danger"
        icon={Trash2}
        title="Apagar este brainstorming?"
        description={
          <>
            <strong className="font-semibold text-foreground">{toDelete?.title}</strong>: o mural, as ideias, os grupos e a lista de participantes são apagados para todos. Quem estiver na sala é avisado. Não dá para desfazer.
          </>
        }
        cancelLabel="Cancelar"
        confirmLabel="Apagar brainstorming"
        loading={deleting}
        loadingLabel="Apagando…"
        keepOpenOnConfirm
        onConfirm={() => void confirmDelete()}
      />

      {children}
    </RitualEntry>
  );
}

