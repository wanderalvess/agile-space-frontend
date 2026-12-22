'use client';

import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ListChecks } from 'lucide-react';
import { DataTable, DataToolbar, LoadingSkeleton, type DataColumn } from '@/components/page';
import { FOCUS_RING, ModalButton, StatusChip } from '@/components/room-kit';
import {
  AsideCard,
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
  StaleListNotice,
} from '@/components/rituals/RitualEntry';
import { shortCreated } from '@/lib/brainstorming-lobby';
import { retroFormatName } from '@/lib/retro-formats';
import {
  filterLobbyRows,
  isRetroInProgress,
  lobbyFiltersFor,
  retroLobbyPhaseLabel,
  type RetroBoardSummary,
  type RetroLobbyFilter,
  type RetroLobbyRow,
} from '@/lib/retro-lobby';
import type { RetroTemplate } from '@/lib/retro-templates';
import { isRetroFinished, retroFinishedAt, supportsRetroLifecycle } from '@/lib/retro-lifecycle';
import type { RetroCard } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RetroFormatChip } from './RetroFormatChip';
import { RetroGuide } from './RetroGuide';
import { dueStatus, formatDueShort } from './retro-room-logic';

/** Leitura dos cartões de uma retro anterior: contagens e ações ainda abertas. */
export interface RetroLobbyDetail {
  summary: RetroBoardSummary;
  open: RetroCard[];
}

export interface RetroLobbyViewProps {
  /** Há squad ativa (sem ela não existe lista da squad). */
  hasSquad: boolean;
  /** Retros da squad e as abertas neste navegador, já sem repetição e da mais nova para a mais antiga. */
  rows: RetroLobbyRow[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  details: Record<string, RetroLobbyDetail>;
  savedFormats: RetroTemplate[];
  isCreating: boolean;
  /** Abre "Nova retro" (com um formato salvo já aplicado, quando vier o id). */
  onNew: (savedFormatId?: string) => void;
  onJoin: (code: string) => void;
  onOpenBoard: (id: string) => void;
  /** Quantas ações em aberto mostrar na lateral. */
  openActionsLimit?: number;
  now?: number;
  /** Janela (nova retro) montada pela página, dentro do mesmo esqueleto. */
  children?: React.ReactNode;
}

type ListTab = 'squad' | 'local';

function shortDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : format(d, "dd 'de' MMM", { locale: ptBR });
}

/**
 * Entrada da Retro: a retro ao vivo (ou a última), as da squad com busca e filtro, as abertas neste navegador, as
 * ações em aberto de retros passadas e os formatos salvos. A página só busca os dados e liga os callbacks.
 */
export function RetroLobbyView({
  hasSquad,
  rows,
  loading,
  failed,
  onRetry,
  details,
  savedFormats,
  isCreating,
  onNew,
  onJoin,
  onOpenBoard,
  openActionsLimit = 6,
  now,
  children,
}: RetroLobbyViewProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  const [tab, setTab] = useState<ListTab>('squad');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RetroLobbyFilter>('all');
  const [mountedAt] = useState(() => Date.now());

  const isInProgress = (r: RetroLobbyRow) => !!r.board && isRetroInProgress(r.board, now ?? mountedAt);
  const squadRows = useMemo(() => rows.filter((r) => r.board), [rows]);
  const localRows = useMemo(() => rows.filter((r) => !r.board), [rows]);
  const live = squadRows.find(isInProgress);
  const bandRow = live ?? squadRows[0] ?? null;
  const openActionsByBoard = useMemo(() => new Map(Object.entries(details).map(([id, d]) => [id, d.open.length])), [details]);
  const filters = lobbyFiltersFor(squadRows);
  // Filtro escolhido que deixou de existir (a lista mudou): volta para "Todas".
  const activeFilter = filters.some((f) => f.id === filter) ? filter : 'all';
  const base = tab === 'local' ? localRows : squadRows;
  const needle = query.trim().toLowerCase();
  const visible = (tab === 'local' ? base : filterLobbyRows(base, activeFilter, openActionsByBoard)).filter((r) => !needle || r.title.toLowerCase().includes(needle));
  const openActions = useMemo(
    () =>
      rows
        .flatMap((r) => (r.board && details[r.id] ? details[r.id].open.map((card) => ({ card, board: r.board! })) : []))
        .slice(0, openActionsLimit),
    [rows, details, openActionsLimit]
  );

  const columns: DataColumn<RetroLobbyRow>[] = [
    {
      id: 'title',
      header: 'Nome',
      primary: true,
      width: 'minmax(0,2fr)',
      cell: (r) => <RoomNameCell href={`/retro/${r.id}`} title={r.title} sub={retroFormatName(r.templateKey) ?? (r.board ? undefined : r.team)} onOpen={() => onOpenBoard(r.id)} />,
    },
    {
      id: 'status',
      header: 'Situação',
      width: '150px',
      cell: (r) => {
        if (!r.board) return <span className="text-sm text-muted-foreground">—</span>;
        const open = openActionsByBoard.get(r.id) ?? 0;
        return (
          <span className="flex flex-col items-start gap-1">
            {isRetroFinished(r.board) ? <StatusChip tone="neutral">Encerrada</StatusChip> : <StatusChip tone={isInProgress(r) ? 'success' : 'neutral'}>{retroLobbyPhaseLabel(r.board)}</StatusChip>}
            {open > 0 && <StatusChip tone="warn">{open === 1 ? '1 ação aberta' : `${open} ações abertas`}</StatusChip>}
          </span>
        );
      },
    },
    {
      id: 'cards',
      header: 'Cartões e ações',
      width: '150px',
      cell: (r) => {
        const d = details[r.id]?.summary;
        if (!d) return <span className="text-sm text-muted-foreground">—</span>;
        return (
          <span className="flex flex-col text-sm">
            {d.cards} {d.cards === 1 ? 'cartão' : 'cartões'}
            {d.actions > 0 && <span className="text-xs text-muted-foreground">{d.actions} {d.actions === 1 ? 'ação' : 'ações'} · {d.actionsDone} {d.actionsDone === 1 ? 'feita' : 'feitas'}</span>}
          </span>
        );
      },
    },
    {
      id: 'created',
      header: 'Criada',
      width: '150px',
      cell: (r) => {
        const closedAt = isRetroFinished(r.board) ? retroFinishedAt(r.board) : null;
        return (
          <span className="flex flex-col text-sm text-muted-foreground">
            {shortCreated(r.createdAt, now ?? mountedAt) || '—'}
            {closedAt && <span className="whitespace-nowrap text-xs">encerrada em {shortDate(closedAt.toISOString())}</span>}
          </span>
        );
      },
    },
    {
      id: 'actions',
      header: 'Ações',
      width: '90px',
      align: 'end',
      cell: (r) => <RoomActionsCell label={isInProgress(r) ? 'Entrar' : 'Abrir'} title={r.title} onOpen={() => onOpenBoard(r.id)} />,
    },
  ];

  const body = tab === 'squad' && !hasSquad ? (
    <NoSquadState what="as retros" />
  ) : tab === 'squad' && loading && squadRows.length === 0 ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando as retros" className="px-5 pb-5" />
  ) : tab === 'squad' && failed && squadRows.length === 0 ? (
    <ListErrorState what="as retros" onRetry={onRetry} />
  ) : base.length === 0 ? (
    tab === 'squad' ? (
      <FirstTimeState ritual="retro" title="Nenhuma retro ainda" description="A primeira retro da squad aparece aqui." createLabel="Nova retro" onCreate={() => onNew()} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
    ) : (
      <QuietEmpty>Nenhuma retro aberta aqui fora da lista da squad.</QuietEmpty>
    )
  ) : (
    <DataTable ariaLabel="Retros" columns={columns} rows={visible} getRowId={(r) => r.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhuma retro neste filtro.</QuietEmpty>} />
  );

  return (
    <RitualEntry
      ritual="retro"
      phrase="O que foi bem, o que melhorar e as ações."
      createLabel="Nova retro"
      onCreate={() => onNew()}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={onJoin}
      band={
        <RitualBand
          loading={loading}
          data={bandRow && {
            // "Ao vivo" só quando o servidor informa o encerramento; no antigo é uma aproximação.
            label: live ? (supportsRetroLifecycle(live.board) ? 'Ao vivo agora' : 'Em andamento') : 'Última retro',
            live: !!live,
            title: bandRow.title,
            detail: (
              <>
                <RetroFormatChip templateKey={bandRow.templateKey} />
                <span>{live ? `Fase: ${retroLobbyPhaseLabel(live.board!)}` : `criada em ${shortDate(bandRow.createdAt)}`}</span>
              </>
            ),
            action: { label: live ? 'Entrar na sala' : 'Abrir', onClick: () => onOpenBoard(bandRow.id) },
          }}
        />
      }
      list={
        <RitualListCard<ListTab>
          label="Lista de retros"
          tabs={[{ id: 'squad', label: 'Da squad' }, { id: 'local', label: 'Abertas neste navegador', count: localRows.length }]}
          tab={tab}
          onTab={(id) => { setTab(id); setFilter('all'); setQuery(''); }}
          toolbar={base.length > 0 && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome', ariaLabel: 'Buscar retro por nome' }}
              filters={tab === 'local' ? undefined : (
                <FilterPills label="Filtrar retros" filters={filters.map((f) => ({ ...f, count: filterLobbyRows(squadRows, f.id, openActionsByBoard).length }))} value={activeFilter} onChange={setFilter} />
              )}
            />
          )}
          footer={tab === 'local' ? LOCAL_TAB_FOOTER : base.length > 0 ? `${visible.length} de ${base.length} na lista.` : undefined}
        >
          {body}
          {tab === 'squad' && failed && squadRows.length > 0 && <StaleListNotice onRetry={onRetry} loading={loading} />}
        </RitualListCard>
      }
      aside={
        <>
          <AsideCard title="Ações em aberto" hint="de retros anteriores">
            {openActions.length === 0 ? (
              <p className="m-0 py-4 text-center text-sm text-muted-foreground">Nenhuma ação em aberto.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {openActions.map(({ card, board }) => {
                  const state = dueStatus(card.dueDate, card.isDone);
                  return (
                    <li key={card.id}>
                      <button
                        type="button"
                        onClick={() => onOpenBoard(board.id)}
                        className={cn('flex w-full items-start gap-2.5 rounded-[10px] border border-border p-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/40', FOCUS_RING)}
                      >
                        <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-sm leading-snug">{card.content}</span>
                          <span className="text-xs text-muted-foreground">{[card.assignee, board.title].filter(Boolean).join(' · ')}</span>
                        </span>
                        {card.dueDate && state !== 'none' && (
                          <span className={cn('shrink-0 text-xs tabular-nums', state === 'overdue' ? 'font-semibold text-red-700 dark:text-red-300' : 'text-muted-foreground')}>
                            {state === 'overdue' ? 'atrasada' : formatDueShort(card.dueDate)}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </AsideCard>

          {savedFormats.length > 0 && (
            <AsideCard label="Formatos salvos" title="Seus formatos salvos" hint="só neste navegador">
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {savedFormats.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center gap-2.5 rounded-[10px] border border-border px-3 py-2.5">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{t.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{retroFormatName(t.template) ?? 'Formato'}</span>
                    </span>
                    <ModalButton className="h-8 px-3 text-[13px]" onClick={() => onNew(t.id)}>Usar</ModalButton>
                  </li>
                ))}
              </ul>
            </AsideCard>
          )}
        </>
      }
    >

      <RetroGuide open={guideOpen} onOpenChange={setGuideOpen} />
      {children}
    </RitualEntry>
  );
}
