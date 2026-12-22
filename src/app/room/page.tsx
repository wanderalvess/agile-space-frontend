'use client';

import React, { useCallback, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Plug, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '@/context/AuthContext';
import { pokerApi } from './api';
import { useToast } from '@/hooks/use-toast';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { DataTable, DataToolbar, LoadingSkeleton, type DataColumn } from '@/components/page';
import { PokerGuide } from '@/components/poker/PokerGuide';
import { useToolHistory } from '@/hooks/useToolHistory';
import { ModuleIntegrationButton } from '@/components/shared/ModuleIntegrationDialog';
import { CreateSessionModal } from '@/components/poker/CreateSessionModal';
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
import { ConfirmDialog, StatusChip } from '@/components/room-kit';
import { roomLobbyStatus, ROOM_LOBBY_STATUS_LABEL, stripNewSessionParam, wantsNewSession, type RoomLobbyStatus } from '@/lib/poker-lobby';
import { shortCreated } from '@/lib/brainstorming-lobby';
import type { Room } from '@/lib/types';

type StatusFilter = 'all' | RoomLobbyStatus;

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'live', label: 'Em andamento' },
  { id: 'waiting', label: 'Aguardando' },
  { id: 'ended', label: 'Encerradas' },
];

const STATUS_TONE: Record<RoomLobbyStatus, 'brand' | 'success' | 'neutral'> = {
  live: 'success',
  waiting: 'brand',
  ended: 'neutral',
};

const DECK_LABEL: Record<string, string> = { hours: 'Horas por papel', fibonacci: 'Fibonacci', tshirt: 'Tamanhos P, M, G' };

type ListTab = 'squad' | 'mine' | 'local';

/** Linha da lista: sala do servidor, ou atalho deste navegador (sem `room`, situação e issues são desconhecidas). */
interface PokerRow {
  id: string;
  title: string;
  team: string;
  createdAt?: string;
  room?: Room;
}

const rowOf = (room: Room): PokerRow => ({ id: room.id, title: room.title || 'Sem título', team: room.team || 'Squad Geral', createdAt: room.createdAt, room });
const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });

export default function PokerHubPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { session } = useAuth();
  const { requestIdentity, userProfile } = useUserContext();
  const { squadId: activeSquadId } = useActiveSquad();

  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsFailed, setRoomsFailed] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [tab, setTab] = useState<ListTab>('squad');
  const [query, setQuery] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);
  const { history: localHistory, loading: loadingHistory, removeRoom: removeLocalRoom } = useToolHistory('poker');

  const currentSquadId = activeSquadId;

  const loadRooms = useCallback(async () => {
    if (!currentSquadId) {
      // Sem squad não há o que listar: sem isto o esqueleto ficava para sempre.
      setLoadingRooms(false);
      return;
    }
    setLoadingRooms(true);
    try {
      const data = await pokerApi.listRooms(currentSquadId);
      setRooms(data);
      setRoomsFailed(false);
    } catch (err) {
      console.error('Erro ao listar salas', err);
      setRoomsFailed(true);
    } finally {
      setLoadingRooms(false);
    }
  }, [currentSquadId]);

  useEffect(() => {
    // Trocou de squad: as salas da anterior não podem ficar na tela, nem se a busca falhar.
    setRooms([]);
    void loadRooms();
  }, [loadRooms]);

  // Backend já devolve só as salas da squad atual — rooms É a lista "da minha squad".
  const myParticipatedRooms = rooms.filter((r) => session?.id && (r.participantIds?.includes(session.id) || r.creatorId === session.id));

  const canDeleteRoom = (r: Room) => !!session?.id && r.creatorId === session.id;

  const openNewSession = () => {
    if (!session) {
      requestIdentity(() => setIsSetupOpen(true));
    } else {
      setIsSetupOpen(true);
    }
  };

  // A Home linka /room?nova=1: abre o diálogo assim que o perfil carrega (antes disso o pedido caía na janela de
  // identidade e se perdia) e limpa o parâmetro da URL. Como na Retro.
  const novaHandledRef = useRef(false);
  useEffect(() => {
    if (novaHandledRef.current || !userProfile) return;
    if (!wantsNewSession(window.location.search)) return;
    novaHandledRef.current = true;
    window.history.replaceState(null, '', stripNewSessionParam(window.location.pathname, window.location.search, window.location.hash));
    setIsSetupOpen(true);
  }, [userProfile]);

  // Atalhos deste navegador que o servidor não lista: confere cada um uma vez e tira o que já foi apagado (404).
  const checkedLocalRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (loadingRooms || roomsFailed || loadingHistory) return;
    const listed = new Set(rooms.map((r) => r.id));
    const pending = localHistory.filter((r) => !listed.has(r.roomId) && !checkedLocalRef.current.has(r.roomId)).slice(0, 10);
    if (pending.length === 0) return;
    pending.forEach((r) => checkedLocalRef.current.add(r.roomId));
    void Promise.allSettled(pending.map((r) => pokerApi.getRoom(r.roomId))).then((settled) => {
      settled.forEach((result, i) => {
        if (result.status === 'rejected' && (result.reason as { status?: number } | undefined)?.status === 404) removeLocalRoom(pending[i].roomId);
      });
    });
  }, [rooms, localHistory, loadingRooms, roomsFailed, loadingHistory, removeLocalRoom]);

  const confirmDeleteRoom = async () => {
    if (!roomToDelete) return;
    setDeletingRoom(true);
    try {
      await pokerApi.deleteRoom(roomToDelete.id);
      setRooms((prev) => prev.filter((r) => r.id !== roomToDelete.id));
      removeLocalRoom(roomToDelete.id);
      toast({ title: 'Sala excluída', description: `"${roomToDelete.title || 'Sem título'}" e o histórico dela foram apagados.` });
      setRoomToDelete(null);
    } catch (err: any) {
      toast({ title: 'Não foi possível excluir a sala', description: err?.message, variant: 'destructive' });
    } finally {
      setDeletingRoom(false);
    }
  };

  const openRoom = (id: string) => router.push(`/room/${id}`);

  // Sessão ao vivo em destaque: a mais recente da squad em andamento (entrar é o que quase todo mundo vem fazer aqui).
  const liveRoom = rooms.find((r) => roomLobbyStatus(r) === 'live') ?? null;
  const bandRoom = liveRoom ?? rooms[0] ?? null;

  const byId = new Map(rooms.map((r) => [r.id, r]));
  const localRows: PokerRow[] = localHistory.map((h) => {
    const room = byId.get(h.roomId);
    return room ? rowOf(room) : { id: h.roomId, title: h.title || 'Sem título', team: h.team || 'Squad Geral', createdAt: h.createdAt };
  });
  const base: PokerRow[] = tab === 'local' ? localRows : (tab === 'mine' ? myParticipatedRooms : rooms).map(rowOf);
  const needle = query.trim().toLowerCase();
  const visible = base.filter(
    (r) => (tab === 'local' || filter === 'all' || (r.room && roomLobbyStatus(r.room) === filter)) && (!needle || r.title.toLowerCase().includes(needle)),
  );
  const countOf = (id: StatusFilter) => (id === 'all' ? base.length : base.filter((r) => r.room && roomLobbyStatus(r.room) === id).length);

  const columns: DataColumn<PokerRow>[] = [
    {
      id: 'title',
      header: 'Nome',
      primary: true,
      width: 'minmax(0,2.2fr)',
      cell: (r) => (
        <RoomNameCell
          href={`/room/${r.id}`}
          title={r.title}
          sub={[tab === 'squad' ? '' : r.team, r.room?.deckType ? DECK_LABEL[r.room.deckType] : ''].filter(Boolean).join(' · ')}
          onOpen={() => openRoom(r.id)}
        />
      ),
    },
    {
      id: 'status',
      header: 'Situação',
      width: '130px',
      cell: (r) => {
        if (!r.room) return <span className="text-sm text-muted-foreground">—</span>;
        const status = roomLobbyStatus(r.room);
        return <StatusChip tone={STATUS_TONE[status]} className="self-start">{ROOM_LOBBY_STATUS_LABEL[status]}</StatusChip>;
      },
    },
    { id: 'issues', header: 'Issues', width: '70px', cell: (r) => <span className="text-sm tabular-nums">{r.room?.issuesQueue?.length ?? '—'}</span> },
    { id: 'created', header: 'Criada', width: '110px', cell: (r) => <span className="text-sm text-muted-foreground">{(r.createdAt && shortCreated(r.createdAt)) || '—'}</span> },
    {
      id: 'actions',
      header: 'Ações',
      width: '130px',
      align: 'end',
      cell: (r) => (
        <RoomActionsCell
          label={r.room && roomLobbyStatus(r.room) === 'live' ? 'Entrar' : 'Abrir'}
          title={r.title}
          onOpen={() => openRoom(r.id)}
          deleteLabel={`Excluir a sala ${r.title}`}
          onDelete={r.room && canDeleteRoom(r.room) ? () => setRoomToDelete(r.room!) : undefined}
        />
      ),
    },
  ];

  const loadingTab = tab === 'local' ? loadingHistory : loadingRooms && rooms.length === 0;
  const body = tab !== 'local' && !currentSquadId ? (
    <NoSquadState what="as sessões" />
  ) : tab !== 'local' && roomsFailed && rooms.length === 0 && !loadingRooms ? (
    <ListErrorState what="as sessões" onRetry={() => void loadRooms()} />
  ) : loadingTab ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando as sessões" className="px-5 pb-5" />
  ) : base.length === 0 ? (
    tab === 'squad' ? (
      <FirstTimeState ritual="poker" title="Nenhuma sessão ainda" description="A primeira sessão da squad aparece aqui." createLabel="Nova sessão" onCreate={openNewSession} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
    ) : (
      <QuietEmpty>{tab === 'mine' ? 'Você ainda não participou de nenhuma sessão.' : 'Nenhuma sessão aberta aqui.'}</QuietEmpty>
    )
  ) : (
    <DataTable ariaLabel="Sessões de Scrum Poker" columns={columns} rows={visible} getRowId={(r) => r.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhuma sessão neste filtro.</QuietEmpty>} />
  );

  return (
    <RitualEntry
      ritual="poker"
      phrase="Estimativas em horas por papel, com votação às cegas."
      createLabel="Nova sessão"
      onCreate={openNewSession}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={openRoom}
      band={
        <RitualBand
          loading={loadingRooms}
          data={bandRoom && {
            label: liveRoom ? 'Ao vivo agora' : 'Última sessão',
            live: !!liveRoom,
            title: bandRoom.title || 'Sem título',
            detail: liveRoom?.sessionStartedAt
              ? `Começou ${ago(liveRoom.sessionStartedAt)}`
              : [ROOM_LOBBY_STATUS_LABEL[roomLobbyStatus(bandRoom)], bandRoom.createdAt ? `criada ${ago(bandRoom.createdAt)}` : ''].filter(Boolean).join(' · '),
            action: { label: liveRoom ? 'Entrar na sala' : 'Abrir', onClick: () => openRoom(bandRoom.id) },
          }}
        />
      }
      list={
        <RitualListCard<ListTab>
          label="Sessões"
          tabs={[
            { id: 'squad', label: 'Da squad' },
            { id: 'mine', label: 'Que participei' },
            { id: 'local', label: 'Abertas neste navegador', count: localRows.length },
          ]}
          tab={tab}
          onTab={(id) => { setTab(id); setFilter('all'); setQuery(''); }}
          toolbar={base.length > 0 && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome', ariaLabel: 'Buscar sessão por nome' }}
              filters={tab === 'local' ? undefined : <FilterPills filters={FILTERS.map((f) => ({ ...f, count: countOf(f.id) }))} value={filter} onChange={setFilter} />}
            />
          )}
          footer={tab === 'local' ? LOCAL_TAB_FOOTER : base.length > 0 ? `${visible.length} de ${base.length} na lista. Excluir aparece só para quem criou.` : undefined}
        >
          {body}
          {tab !== 'local' && roomsFailed && rooms.length > 0 && <StaleListNotice onRetry={() => void loadRooms()} loading={loadingRooms} />}
        </RitualListCard>
      }
      aside={
        <AsideCard title="Integração" hint="para quem automatiza">
          <p className="m-0 flex items-start gap-2.5 text-[13px] text-muted-foreground">
            <Plug className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" /> Use o Poker por API ou MCP: endereços, chave e exemplo pronto.
          </p>
          <div><ModuleIntegrationButton moduleId="poker" /></div>
        </AsideCard>
      }
    >
      <ConfirmDialog
        open={!!roomToDelete}
        onOpenChange={(open) => { if (!open && !deletingRoom) setRoomToDelete(null); }}
        tone="danger"
        icon={Trash2}
        title="Excluir a sala?"
        description={<>A sala <strong className="text-foreground">{roomToDelete?.title || 'Sem título'}</strong> sai para todos, com os votos, o histórico de rodadas e o chat. Não dá para desfazer.</>}
        cancelLabel="Cancelar"
        confirmLabel="Excluir sala"
        loading={deletingRoom}
        loadingLabel="Excluindo…"
        keepOpenOnConfirm
        onConfirm={() => { void confirmDeleteRoom(); }}
      />

      <PokerGuide open={guideOpen} onOpenChange={setGuideOpen} />
      <CreateSessionModal open={isSetupOpen} onOpenChange={setIsSetupOpen} onCreatingChange={setIsCreating} />
    </RitualEntry>
  );
}
