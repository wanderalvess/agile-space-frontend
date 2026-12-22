'use client';
import { plural } from '@/lib/plural';

export const dynamic = 'force-dynamic';

import { JIRA_PUBLISH_EVENT } from '@/app/room/jira-publish-api';
import { canonicalCargo } from '@/lib/cargo';
import { useState, useEffect, useMemo, useCallback, use, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { DeckType, Participant, Role, Room, Vote, VotingRound, Issue, GlobalRole, ConfidenceLevel } from '@/lib/types';
import { PokerRoom } from '@/components/poker/PokerRoom';
import { AsyncPokerRoom } from '@/components/poker/AsyncPokerRoom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { NotFound } from '@/components/NotFound';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { getAuthToken } from '@/lib/auth-client';
import { FeedbackWidget } from '@/components/feedback-widget';
import { isValidJiraKey } from '@/lib/utils';
import { summarizeRound } from '@/lib/poker-results';
import { canParticipantVote, getParticipantCategory, formatBaselineDisplay, computeSessionBreakdown, computeTopicTiming, isParticipantPresent, resolveRoundingMode, shouldAutoReveal, votingCargosOf } from '@/lib/poker-utils';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { useRoomPresence } from '@/hooks/useRoomPresence';
import { createPresenceSession, withPresenceParam } from '@/lib/room-presence';
import { pokerApi, ROOM_CONFLICT_EVENT, RoomConflictError } from '../api';
import { authFetch } from '@/lib/auth-client';
import { squadApi } from '@/app/squad/api';
import { openOrCreateRetro } from '@/lib/sprintCycleNav';
import { rememberOpenedRoom } from '@/hooks/useToolHistory';
import { removeLocalRoomMeta } from '@/lib/health-check-lobby';
import { ConfirmDialog, ModalButton } from '@/components/room-kit';
import { Trash2 } from 'lucide-react';

const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
};

export default function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const roomId = resolvedParams.id;
  const router = useRouter();
  const { toast } = useToast();
  const { session, isLoading } = useAuth();
  const { userProfile, requestIdentity, isInitializing } = useUserContext();
  const { squadId: activeSquadId } = useActiveSquad();

  useEffect(() => {
    // isInitializing precisa estar false também, senão requestIdentity() dispara
    // à toa numa janela em que userProfile ainda não terminou de carregar do
    // UserContext (mesma causa do modal de perfil abrindo sozinho no retro).
    if (!isLoading && !isInitializing && !userProfile) {
      requestIdentity();
    }
  }, [isLoading, isInitializing, userProfile, requestIdentity]);

  // Fallback seguro de offset de relógio local/servidor
  const clockOffset = 0;

  // Alarme do timer ligado por padrão: sem ele o fim do tempo passava despercebido. Quem desligou continua desligado.
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [feedbackSignal, setFeedbackSignal] = useState<number | undefined>();
  const [hasJoined, setHasJoined] = useState(false);
  // Entrada recusada (ex.: o facilitador tirou a pessoa) ou sem conexão: para de tentar e mostra o motivo.
  const [joinError, setJoinError] = useState<string | null>(null);

  // States locais carregados via REST e sincronizados via WebSocket
  const [roomData, setRoomData] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [votingRounds, setVotingRounds] = useState<VotingRound[]>([]);
  const [reactions, setReactions] = useState<{ id: string; uid: string; emoji: string; ts: string; nickname?: string }[]>([]);
  const [messagesByChannel, setMessagesByChannel] = useState<Record<string, any[]>>({});

  const [isRoomLoading, setIsRoomLoading] = useState(true);
  const [areParticipantsLoading, setAreParticipantsLoading] = useState(true);

  // Relógio de presença: sem ele "online" só era recalculado quando a lista de participantes mudava.
  const [presenceTick, setPresenceTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setPresenceTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  // Presença do WebSocket (`?presence=1`): null = o servidor não informa (backend antigo, ainda sem snapshot) e
  // vale o heartbeat de `lastSeen`, como sempre foi.
  const presence = useRoomPresence({ module: 'poker', roomId });
  const socketOnline = presence.online;
  const presenceBindings = presence.bindings;

  const onlineParticipants = useMemo(
    () => (participants || []).filter(p => isParticipantPresent(p, presenceTick, socketOnline)),
    [participants, presenceTick, socketOnline]
  );

  // Falhas de ação aparecem para o usuário (antes só iam para o console). Conflito de versão já tem aviso próprio.
  const notifyError = useStableCallback((err: unknown) => {
    console.error(err);
    if (err instanceof RoomConflictError) return;
    toast({
      title: 'Não foi possível concluir a ação',
      description: err instanceof Error ? err.message : 'Tente novamente.',
      variant: 'destructive',
    });
  });

  // Nota de decisão digitada e ainda não gravada. O campo grava ao perder o foco, e o clique em "Salvar" tira o
  // foco dele: as duas gravações partiam da mesma versão e a segunda dava 409. Por isso ela espera um instante e,
  // se outra gravação da sala sair antes, vai junto nela.
  const pendingNoteRef = useRef<{ issueId: string; note: string | null; timer: ReturnType<typeof setTimeout> } | null>(null);
  const saveRoom = useCallback((updates: Partial<Room>): Promise<Room> => {
    const pending = pendingNoteRef.current;
    if (!pending) return pokerApi.saveOrUpdateRoom(updates);
    clearTimeout(pending.timer);
    pendingNoteRef.current = null;
    return pokerApi.saveOrUpdateRoom({
      ...updates,
      issuesQueue: (updates.issuesQueue || []).map(i => (i.id === pending.issueId ? { ...i, decisionNote: pending.note } : i)),
    });
  }, []);

  const hasActiveHost = useMemo(() => {
    if (!roomData) return false;
    return onlineParticipants.some(p => p.id === roomData.creatorId || p.role === 'organizador');
  }, [roomData, onlineParticipants]);

  const currentUser = useMemo(() => participants?.find(p => p.id === session?.id && p.roomId === roomId) || null, [participants, session, roomId]);
  const isCurrentUserFacilitator = useMemo(() => {
    if (!session || !roomData) return false;
    if (session.id === roomData.creatorId || currentUser?.role === 'organizador') return true;
    // Fallback: se o criador/organizador cair ou sair, o primeiro integrante técnico online assume a facilitação temporária
    if (!hasActiveHost && currentUser && currentUser.role !== 'spectator') {
      const firstEligible = onlineParticipants.find(p => p.role !== 'spectator');
      return firstEligible?.id === session.id;
    }
    return false;
  }, [session, roomData, currentUser, hasActiveHost, onlineParticipants]);

  // Vários participantes podem facilitar (PO, Tech Lead, Agile Master). O que a sala faz sozinha (iniciar por
  // quórum, revelar, salvar no consenso) sai do navegador de um só, senão as gravações colidem.
  const runsAutomations = useMemo(() => {
    if (!isCurrentUserFacilitator || !session || !roomData) return false;
    const hosts = onlineParticipants.filter(p => p.id === roomData.creatorId || p.role === 'organizador').map(p => p.id).sort();
    if (hosts.length === 0) return true;
    return (hosts.includes(roomData.creatorId || '') ? roomData.creatorId : hosts[0]) === session.id;
  }, [isCurrentUserFacilitator, session, roomData, onlineParticipants]);

  const reactionsEnabled = !!roomData?.settings?.reactions;


  const currentUserVote = useMemo(() => votes?.find(v => v.participantId === currentUser?.id)?.value || null, [votes, currentUser]);
  const savedConfidence = useMemo(() => votes?.find(v => v.participantId === currentUser?.id)?.confidence || null, [votes, currentUser]);
  // Confiança marcada antes de votar: fica guardada aqui e vai junto com o voto, em vez de o seletor ficar travado.
  const [pendingConfidence, setPendingConfidence] = useState<ConfidenceLevel | null>(null);
  const currentUserConfidence = savedConfidence ?? pendingConfidence;

  const handleOpenFeedback = useCallback(() => {
    setFeedbackSignal(Date.now());
  }, []);

  // Excluir a sala (menu da sala): quem criou ou admin; o servidor confere de novo e recusa os demais.
  const [deleteRoomOpen, setDeleteRoomOpen] = useState(false);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const canDeleteRoom = !!session?.id && !!roomData && (roomData.creatorId === session.id || userProfile?.role === 'admin');
  const confirmDeleteRoom = useCallback(async () => {
    setDeletingRoom(true);
    try {
      await pokerApi.deleteRoom(roomId);
      removeLocalRoomMeta(roomId, typeof window === 'undefined' ? undefined : window.localStorage);
      toast({ title: 'Sala excluída', description: 'A sala e o histórico dela foram apagados.' });
      router.push('/room');
    } catch (err: any) {
      toast({ title: 'Não foi possível excluir a sala', description: err?.message, variant: 'destructive' });
      setDeletingRoom(false);
    }
  }, [roomId, router, toast]);
  const deleteRoomDialog = (
    <ConfirmDialog
      open={deleteRoomOpen}
      onOpenChange={(open) => { if (!open && !deletingRoom) setDeleteRoomOpen(false); }}
      tone="danger"
      icon={Trash2}
      title="Excluir a sala?"
      description={<>A sala <strong className="text-foreground">{roomData?.title || 'Sem título'}</strong> sai para todos, com os votos, o histórico de rodadas e o chat. Não dá para desfazer.</>}
      cancelLabel="Cancelar"
      confirmLabel="Excluir sala"
      loading={deletingRoom}
      loadingLabel="Excluindo…"
      keepOpenOnConfirm
      onConfirm={() => { void confirmDeleteRoom(); }}
    />
  );
  const onDeleteRoom = canDeleteRoom ? () => setDeleteRoomOpen(true) : undefined;

  const handleOpenRetro = useCallback(async () => {
    const activeIssue = roomData?.issuesQueue?.find(i => i.id === roomData.activeIssueId) || roomData?.issuesQueue?.[0];
    const issueProjectKey = activeIssue?.key?.includes('-') ? activeIssue.key.split('-')[0].toUpperCase() : '';
    const squadId = (roomData?.team && roomData.team !== 'Squad Geral' && roomData.team !== 'Geral')
      ? roomData.team
      : (issueProjectKey || activeSquadId);
    if (!squadId) {
      toast({ title: "Squad não identificada", description: "Não foi possível resolver a squad desta sala.", variant: "destructive" });
      return;
    }
    try {
      const squad = await squadApi.getSquad(squadId);
      const sprintId = squad?.activeSprintId;
      if (!sprintId) {
        toast({ title: "Sem sprint ativa", description: "Essa squad não tem sprint ativa configurada.", variant: "destructive" });
        return;
      }
      openOrCreateRetro(router, sprintId, squadId);
    } catch (err) {
      console.error('[Poker] Falha ao resolver sprint ativa da squad:', err);
      toast({ title: "Erro", description: "Não foi possível abrir a retrospectiva.", variant: "destructive" });
    }
  }, [roomData?.team, roomData?.issuesQueue, roomData?.activeIssueId, activeSquadId, router, toast]);

  // Versão otimista da sala já aplicada: um eco do WebSocket ou um GET que chegam atrasados
  // (versão menor) não podem desfazer um estado mais novo.
  const roomVersionRef = useRef(-1);
  const applyRoom = useCallback((next: Room) => {
    const v = typeof next.version === 'number' ? next.version : null;
    if (v !== null) {
      if (v < roomVersionRef.current) return;
      roomVersionRef.current = v;
    }
    setRoomData(next);
  }, []);
  const reloadSeqRef = useRef(0);
  // Cartas do chat já carregadas por canal; limpo ao reconectar para ressincronizar o que se perdeu offline.
  const loadedChannelsRef = useRef<Set<string>>(new Set());
  const [chatReloadKey, setChatReloadKey] = useState(0);

  const reloadRoomData = useCallback(async () => {
    if (!session) return;
    const seq = ++reloadSeqRef.current;
    try {
      const [room, partsList, votesList, roundsList] = await Promise.all([
        pokerApi.getRoom(roomId),
        pokerApi.getParticipants(roomId),
        pokerApi.getVotes(roomId),
        pokerApi.getRounds(roomId, 0) // 0 = todas: com 100, sessão longa perdia as primeiras no relatório
      ]);
      // Uma recarga mais nova já saiu: esta resposta é velha.
      if (seq !== reloadSeqRef.current) return;
      applyRoom(room);
      // Quem entrou por link (ou abriu uma sala já encerrada) também fica com o atalho em "Abertas neste navegador".
      if (room?.id) {
        rememberOpenedRoom(
          { roomId: room.id, type: 'poker', title: room.title || 'Sem título', team: room.team || '', createdBy: room.creatorId, createdAt: room.createdAt || new Date().toISOString() },
          typeof window === 'undefined' ? undefined : window.localStorage,
        );
      }
      setParticipants(partsList);
      setVotes(votesList);
      // Sem limite o servidor não garante a ordem, e a sala conta com a mais recente primeiro.
      setVotingRounds([...roundsList].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
    } catch (e) {
      console.error("Erro ao carregar dados da sala de Poker:", e);
    } finally {
      setIsRoomLoading(false);
      setAreParticipantsLoading(false);
    }
  }, [roomId, session, applyRoom]);

  // Presença: o heartbeat grava no servidor mas não gera evento, então os `lastSeen` locais envelhecem
  // e todo mundo parecia offline. Um GET leve a cada 20s mantém o estado fiel.
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => {
      pokerApi.getParticipants(roomId).then(list => {
        setParticipants(prev => {
          const same = prev.length === list.length && prev.every((p, i) =>
            p.id === list[i].id && p.lastSeen === list[i].lastSeen && p.role === list[i].role && p.nickname === list[i].nickname);
          return same ? prev : list;
        });
      }).catch(() => { /* próxima volta tenta de novo */ });
    }, 20000);
    return () => clearInterval(timer);
  }, [roomId, session]);

  // Votos às cegas: o servidor só entrega os valores depois da revelação, então busca de novo ao revelar.
  const blindVotes = !!roomData?.settings?.blindVotes;
  const revealedKey = `${roomData?.votesRevealed ? 1 : 0}:${(roomData?.revealedIssues || []).length}`;
  useEffect(() => {
    if (!session || !blindVotes || revealedKey === '0:0') return;
    pokerApi.getVotes(roomId).then(setVotes).catch(notifyError);
  }, [session, blindVotes, revealedKey, roomId]);

  // Conflito de gravação: duas ações partiram da mesma versão da sala e o backend recusou a mais
  // lenta (409). Recarrega o estado real e avisa, em vez de falhar em silêncio ou sobrescrever.
  // Vários conflitos em sequência (ações encadeadas) viram um único aviso e uma única recarga.
  const lastConflictAtRef = useRef(0);
  useEffect(() => {
    const onConflict = (e: Event) => {
      const detail = (e as CustomEvent<{ roomId?: string }>).detail;
      if (detail?.roomId && detail.roomId !== roomId) return;
      const now = Date.now();
      if (now - lastConflictAtRef.current < 2000) return;
      lastConflictAtRef.current = now;
      reloadRoomData();
      toast({
        title: 'A sala mudou',
        description: 'Outra pessoa atualizou a sala antes da sua ação ser salva. Os dados foram recarregados; repita a ação se ainda for necessária.',
      });
    };
    window.addEventListener(ROOM_CONFLICT_EVENT, onConflict);
    return () => window.removeEventListener(ROOM_CONFLICT_EVENT, onConflict);
  }, [roomId, reloadRoomData, toast]);

  // Conexão WebSocket com Reconexão Automática e Carga Inicial
  useEffect(() => {
    if (!session) return;

    reloadRoomData();

    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';
    const wsBase = apiBase.replace(/^http/, 'ws').replace(/\/api$/, '/ws/poker/') + roomId;

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    let attempt = 0;
    // `PRESENCE_UPDATED` é consumido aqui e nunca chega ao `default` do switch (que recarrega a sala toda).
    const presenceSession = createPresenceSession({
      onPresence: presenceBindings.onPresence,
      onMissing: presenceBindings.onPresenceMissing,
    });

    const connect = () => {
    presenceSession.start(false);
    // Token lido a cada tentativa: o de antes pode ter expirado durante a queda.
    const ws = new WebSocket(withPresenceParam(wsBase + '?token=' + encodeURIComponent(getAuthToken() || '')));
    socket = ws;

    ws.onopen = () => {
      presenceSession.start(true);
      // Reconectou: o que aconteceu enquanto estava fora (votos, sala, chat) não chegou por evento.
      if (attempt > 0) {
        loadedChannelsRef.current.clear();
        setChatReloadKey(k => k + 1);
        reloadRoomData();
      }
      attempt = 0;
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (presenceSession.handle(data)) return;
        switch (data.type) {
          case 'ROOM_UPDATED':
            if (data.payload) {
              applyRoom(data.payload);
            }
            break;

          case 'JIRA_PUBLISH_UPDATED':
            // A fila do Jira vive dentro do PokerRoom; ele escuta este evento de janela.
            if (data.payload && typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent(JIRA_PUBLISH_EVENT, { detail: data.payload }));
            }
            break;

          case 'PARTICIPANT_JOINED':
            if (data.payload) {
              setParticipants(prev => {
                const idx = prev.findIndex(p => p.id === data.payload.id);
                if (idx >= 0) {
                  const updated = [...prev];
                  updated[idx] = data.payload;
                  return updated;
                }
                return [...prev, data.payload];
              });
            }
            break;

          case 'PARTICIPANT_LEFT':
            if (data.payload?.userId) {
              setParticipants(prev => prev.filter(p => p.id !== data.payload.userId));
            }
            break;

          case 'VOTE_SAVED':
            if (data.payload) {
              setVotes(prev => {
                // Sala assíncrona guarda um voto por tarefa: a identidade é o id, não só o participante.
                const idx = prev.findIndex(v => data.payload.id && v.id
                  ? v.id === data.payload.id
                  : v.participantId === data.payload.participantId);
                if (idx >= 0) {
                  const updated = [...prev];
                  updated[idx] = data.payload;
                  return updated;
                }
                return [...prev, data.payload];
              });
            }
            break;

          case 'VOTE_REMOVED':
            if (data.payload?.userId) {
              const { userId, issueId } = data.payload;
              setVotes(prev => prev.filter(v => !(v.participantId === userId && (!issueId || v.issueId === issueId))));
            }
            break;

          case 'VOTES_CLEARED':
            setVotes([]);
            break;

          case 'ROUND_SAVED':
            if (data.payload) {
              setVotingRounds(prev => {
                const exists = prev.some(r => r.id === data.payload.id);
                if (exists) {
                  return prev.map(r => r.id === data.payload.id ? data.payload : r);
                }
                return [data.payload, ...prev];
              });
            }
            break;

          case 'ROUNDS_CLEARED':
            setVotingRounds([]);
            break;

          case 'ROOM_DELETED':
            // Quem criou a sala a excluiu: não há mais o que mostrar aqui.
            removeLocalRoomMeta(roomId, typeof window === 'undefined' ? undefined : window.localStorage);
            toast({ title: 'Sala excluída', description: 'Quem criou a sala a excluiu. Voltando para o Poker.' });
            router.push('/room');
            break;

          case 'REACTION':
            setReactions(prev => {
              const updated = [...prev, {
                id: generateId(),
                uid: data.uid,
                emoji: data.emoji,
                ts: data.ts,
                nickname: data.nickname
              }];
              return updated.slice(-20);
            });
            break;

          case 'CHAT_MESSAGE_SAVED':
            if (data.payload) {
              const msg = data.payload;
              const channel = msg.channelId;
              if (channel) {
                setMessagesByChannel(prev => {
                  const currentList = prev[channel] || [];
                  const exists = currentList.some(m => m.id === msg.id);
                  if (exists) {
                    return {
                      ...prev,
                      [channel]: currentList.map(m => m.id === msg.id ? msg : m)
                    };
                  }
                  return {
                    ...prev,
                    [channel]: [...currentList, msg]
                  };
                });
              }
            }
            break;

          case 'CHAT_MESSAGE_DELETED':
            if (data.payload?.messageId && data.payload?.channelId) {
              const { messageId, channelId } = data.payload;
              setMessagesByChannel(prev => ({
                ...prev,
                [channelId]: (prev[channelId] || []).filter(m => m.id !== messageId)
              }));
            }
            break;

          case 'REFRESH_ROOM':
          default:
            reloadRoomData();
            break;
        }
      } catch (err) {
        console.error("Erro ao processar mensagem do WebSocket:", err);
        reloadRoomData();
      }
    };

    ws.onclose = () => {
      presenceSession.stop();
      if (disposed) return;
      // Backoff exponencial (1s, 2s, 4s… até 30s) e ressincroniza a cada tentativa.
      const delay = Math.min(30000, 1000 * 2 ** attempt);
      attempt += 1;
      console.warn(`Conexão WebSocket fechada. Reconectando em ${Math.round(delay / 1000)}s...`);
      reloadRoomData();
      reconnectTimer = setTimeout(connect, delay);
    };
    };

    connect();

    return () => {
      disposed = true;
      presenceSession.stop();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [roomId, session, reloadRoomData, applyRoom, presenceBindings]);

  // Já esteve na lista desta sala: se sumiu dela, foi removido (ou saiu) e não pode entrar de novo sozinho.
  const joinedOnceRef = useRef(false);
  useEffect(() => {
    joinedOnceRef.current = false;
    setHasJoined(false);
    setJoinError(null);
  }, [roomId]);

  // 3. IDENTIDADE GLOBAL E REGISTRO AUTOMÁTICO
  const mapGlobalToPokerRole = (role: GlobalRole | undefined): Role => {
    switch (canonicalCargo(role)) {
      case 'Analista de QA':
        return 'qa';
      case 'Agile Master':
      case 'Scrum Master':
      case 'Scrum Master / Agile Coach':
      case 'Product Owner':
      case 'Product Owner (PO)':
      case 'Tech Lead':
      case 'Arquiteto(a) / Tech Lead':
      case 'People Lead':
      case 'SME':
        return 'organizador';
      case 'Stakeholder / Observador':
        return 'spectator';
      case 'Designer':
      case 'UX':
      case 'Designer / UI-UX':
      case 'Desenvolvedor(a)':
      default:
        return 'dev';
    }
  };

  useEffect(() => {
    if (isLoading || !session || !userProfile || !roomData || hasJoined || joinError || joinedOnceRef.current) {
      return;
    }

    const runJoin = async () => {
      try {
        const existingParts = await pokerApi.getParticipants(roomId);
        const alreadyInThisRoom = existingParts.some(p => p.id === session.id);

        if (!alreadyInThisRoom) {
          const newParticipant: Participant = {
            id: session.id,
            roomId: roomId,
            nickname: userProfile.name,
            email: userProfile.email || '',
            role: mapGlobalToPokerRole(userProfile.cargo as GlobalRole),
            // O cargo da administração (lib/cargo.ts): o mesmo em todas as telas.
            globalRole: (userProfile.cargo || undefined) as GlobalRole | undefined,
            isFacilitator: session.id === roomData.creatorId,
          };
          await pokerApi.joinRoom(roomId, newParticipant);
        }

        // participantIds é registrado pelo próprio backend no join (com a sala travada): gravar a sala
        // inteira daqui dava 409 em entradas simultâneas.
        reloadRoomData();
      } catch (error) {
        console.error('Falha ao entrar na sala:', error);
        const { status, detail } = error as { status?: number; detail?: string };
        setJoinError(status === 403 && detail ? detail : 'Verifique sua conexão e tente novamente.');
      }
    };

    runJoin();
  }, [session, userProfile, roomData, isLoading, roomId, hasJoined, joinError, reloadRoomData]);

  // 3.1 SINCRONIZAÇÃO DE PERFIL
  const lastSyncedProfileRef = useRef<{ name: string; role: string; email?: string } | null>(null);
  useEffect(() => {
    if (!session || !userProfile || !currentUser) return;

    if (
      lastSyncedProfileRef.current && 
      lastSyncedProfileRef.current.name === userProfile.name && 
      lastSyncedProfileRef.current.role === (userProfile.cargo || '') &&
      lastSyncedProfileRef.current.email === (userProfile.email || '')
    ) return;

    const needsNameUpdate = currentUser.nickname !== userProfile.name;
    const needsRoleUpdate = (currentUser.globalRole || '') !== (userProfile.cargo || '');
    const needsEmailUpdate = (currentUser.email || '') !== (userProfile.email || '');

    if (needsNameUpdate || needsRoleUpdate || needsEmailUpdate) {
      const updates = { ...currentUser };
      if (needsNameUpdate) updates.nickname = userProfile.name;
      if (needsEmailUpdate) updates.email = userProfile.email || '';
      if (needsRoleUpdate) {
        updates.globalRole = (userProfile.cargo || undefined) as GlobalRole | undefined;
        updates.role = mapGlobalToPokerRole(userProfile.cargo as GlobalRole);
      }
      lastSyncedProfileRef.current = { 
        name: userProfile.name, 
        role: userProfile.cargo || '',
        email: userProfile.email || ''
      };
      pokerApi.joinRoom(roomId, updates).catch(err => {
        // libera nova tentativa na próxima mudança de perfil/participante
        lastSyncedProfileRef.current = null;
        console.error(err);
      });
    } else {
      lastSyncedProfileRef.current = { 
        name: userProfile.name, 
        role: userProfile.cargo || '',
        email: userProfile.email || ''
      };
    }
  }, [session, userProfile, currentUser, roomId]);

  useEffect(() => {
    if (currentUser) joinedOnceRef.current = true;
    setHasJoined(!!currentUser);
  }, [currentUser]);

  // Carga das mensagens do chat da sala (canal geral e canais relevantes). Cada canal é buscado uma vez
  // (e de novo após reconectar); a lista de participantes mudar não refaz tudo, e o que já chegou pelo
  // WebSocket é mesclado em vez de sobrescrito.
  const participantIdsKey = (participants || []).map(p => p.id).sort().join(',');
  useEffect(() => {
    if (!currentUser || !roomId) return;
    const channelsToLoad = ['geral'];
    const myCat = getParticipantCategory(currentUser);
    if (myCat) channelsToLoad.push(`role-${myCat}`);

    (participants || []).forEach(p => {
      if (p.id !== currentUser.id) {
        channelsToLoad.push(`dm_${[currentUser.id, p.id].sort().join('_')}`);
      }
    });

    channelsToLoad.forEach(channelId => {
      if (loadedChannelsRef.current.has(channelId)) return;
      loadedChannelsRef.current.add(channelId);
      pokerApi.getChatMessages(roomId, channelId)
        .then(msgs => {
          setMessagesByChannel(prev => {
            const byId = new Map<string, any>();
            [...(msgs || []), ...(prev[channelId] || [])].forEach(m => byId.set(m.id, m));
            const merged = [...byId.values()].sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
            return { ...prev, [channelId]: merged };
          });
        })
        .catch(err => {
          loadedChannelsRef.current.delete(channelId);
          console.error(`Erro ao carregar mensagens do canal ${channelId}:`, err);
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, participantIdsKey, roomId, chatReloadKey]);

  // Heartbeat de presença: envia lastSeen silenciosamente via REST a cada 25s
  useEffect(() => {
    if (!currentUser) return;
    const beat = () => {
      pokerApi.sendHeartbeat(roomId, currentUser.id).catch(err => console.error("Heartbeat error", err));
    };
    beat();
    const interval = setInterval(beat, 25000);
    return () => clearInterval(interval);
  }, [currentUser?.id, roomId]);

  // Início explícito da cerimônia: o facilitador aperta "Iniciar Refinamento".
  const handleStartSession = useCallback(() => {
    if (!roomData || !isCurrentUserFacilitator) return;
    const now = new Date().toISOString();
    const newQueue = (roomData.issuesQueue || []).map(i =>
      i.id === roomData.activeIssueId ? { ...i, startedAt: now } : i
    );
    saveRoom({
      ...roomData,
      sessionStartedAt: now,
      sessionEndedAt: undefined,
      issuesQueue: newQueue,
    }).then(() => {
      toast({ title: 'Refinamento iniciado!', description: 'O cronômetro da sessão começou agora.' });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, toast]);

  // Auto-início por quórum: o efeito abaixo já carimba o startedAt sozinho a
  // partir do 2º item (quando o facilitador troca de tarefa ativa), mas o 1º
  // item nasce ativo sem nenhuma troca para disparar isso — por isso hoje
  // depende 100% de alguém clicar em "Iniciar Refinamento". Assim que houver
  // 1 dev + 1 QA online na sala (offline = aba fechada, não conta — mesmo
  // critério de `isParticipantPresent` usado no quórum de votação), inicia
  // sozinho, sem esperar o clique.
  useEffect(() => {
    if (!runsAutomations || !roomData) return;
    if (roomData.sessionStartedAt || roomData.sessionEndedAt || !roomData.activeIssueId) return;

    const nowMs = Date.now();
    const hasDev = participants.some(p => p.role === 'dev' && isParticipantPresent(p, nowMs, socketOnline));
    const hasQa = participants.some(p => p.role === 'qa' && isParticipantPresent(p, nowMs, socketOnline));
    if (!hasDev || !hasQa) return;

    const now = new Date(nowMs).toISOString();
    saveRoom({
      ...roomData,
      sessionStartedAt: now,
      sessionEndedAt: undefined,
      issuesQueue: (roomData.issuesQueue || []).map(i =>
        i.id === roomData.activeIssueId ? { ...i, startedAt: now } : i
      ),
    }).then(() => {
      toast({
        title: 'Refinamento iniciado automaticamente',
        description: 'Quórum atingido (1 dev + 1 QA online) — o cronômetro começou.',
      });
    }).catch(notifyError);
  }, [runsAutomations, roomData, participants, socketOnline, toast]);

  // O startedAt da tarefa ativa e o cronômetro automático são do servidor, na mesma gravação que troca a tarefa.

  // Título Dinâmico da Aba
  useEffect(() => {
    const baseTitle = "Portal Tech V&D";
    const moduleName = "Scrum Poker";
    const sessionName = roomData?.title || roomData?.team;
    
    if (sessionName) {
      document.title = `${sessionName} | ${moduleName} | ${baseTitle}`;
    } else {
      document.title = `${moduleName} | ${baseTitle}`;
    }
  }, [roomData]);

  useEffect(() => {
    if (hasJoined && !currentUser && participants.length > 0) {
      toast({
        title: "Você saiu da sala",
        description: "Você foi removido ou a sessão expirou.",
      });
      router.push('/');
    }
  }, [hasJoined, currentUser, participants, router, toast]);

  useEffect(() => {
    const storedSoundPref = localStorage.getItem('poker-sound-enabled');
    if (storedSoundPref !== null) {
      setIsSoundEnabled(storedSoundPref === 'true');
    }
  }, []);

  const handleSetIsSoundEnabled = useCallback((enabled: boolean) => {
    localStorage.setItem('poker-sound-enabled', String(enabled));
    setIsSoundEnabled(enabled);
  }, []);

  const handleUpdateSettings = useCallback((newSettings: Partial<NonNullable<Room['settings']>>) => {
    if (!isCurrentUserFacilitator || !roomData || !newSettings) return;
    saveRoom({
      ...roomData,
      settings: { ...roomData.settings, ...newSettings }
    }).catch(notifyError);
  }, [isCurrentUserFacilitator, roomData]);

  const handleUpdateParticipantRole = useCallback((participantId: string, newRole: Role) => {
    if (!isCurrentUserFacilitator || !participants) return;
    const target = participants.find(p => p.id === participantId);
    if (!target) return;
    pokerApi.joinRoom(roomId, {
      ...target,
      role: newRole
    }).catch(notifyError);
  }, [isCurrentUserFacilitator, participants, roomId]);

  // Atualização otimista: o voto aparece na hora (o eco do servidor só confirma) e volta ao valor anterior
  // se a gravação falhar, em vez de a tela mostrar um voto que o servidor nunca recebeu.
  const handleVote = useCallback((voteValue: string) => {
    if (!currentUser || !roomData) return;
    if (!canParticipantVote(currentUser, votingCargosOf(roomData.settings))) return;
    if (roomData.votesRevealed) return;

    const previous = votes.find(v => v.participantId === currentUser.id);
    const restore = () => setVotes(prev => {
      const rest = prev.filter(v => v.participantId !== currentUser.id);
      return previous ? [...rest, previous] : rest;
    });

    if (voteValue === currentUserVote) {
      setVotes(prev => prev.filter(v => v.participantId !== currentUser.id));
      pokerApi.removeVote(roomId, currentUser.id).catch(err => { restore(); notifyError(err); });
      return;
    }

    const newVote: Partial<Vote> = {
      id: roomId + "_" + currentUser.id,
      participantId: currentUser.id,
      roomId: roomId,
      value: voteValue,
      timestamp: new Date().toISOString(),
      participantNickname: currentUser.nickname,
      participantRole: currentUser.role,
      participantGlobalRole: currentUser.globalRole,
      issueId: roomData.activeIssueId || undefined,
      // trocar de carta mantém a confiança já marcada
      confidence: previous?.confidence ?? pendingConfidence ?? undefined,
    };
    setPendingConfidence(null);
    setVotes(prev => [...prev.filter(v => v.participantId !== currentUser.id), newVote as Vote]);
    pokerApi.saveVote(roomId, newVote)
      .then(saved => setVotes(prev => prev.map(v => v.participantId === saved.participantId ? saved : v)))
      .catch(err => { restore(); notifyError(err); });
  }, [currentUser, currentUserVote, votes, roomId, roomData, notifyError, pendingConfidence]);

  // A confiança guardada sem voto vale só para a tarefa na mesa.
  useEffect(() => { setPendingConfidence(null); }, [roomData?.activeIssueId, roomData?.votesRevealed]);

  const handleSetConfidence = useCallback((confidence: ConfidenceLevel) => {
    if (!currentUser) return;
    if (!currentUserVote) {
      setPendingConfidence(prev => (prev === confidence ? null : confidence));
      return;
    }

    const base = votes.find(v => v.participantId === currentUser.id);
    const updatedConfidence = confidence === currentUserConfidence ? undefined : confidence;
    // Reenvia o voto completo (apelido, papel, tarefa): o servidor grava a linha inteira.
    const next: Partial<Vote> = {
      id: roomId + "_" + currentUser.id,
      participantId: currentUser.id,
      roomId: roomId,
      value: currentUserVote,
      timestamp: base?.timestamp || new Date().toISOString(),
      participantNickname: base?.participantNickname || currentUser.nickname,
      participantRole: base?.participantRole || currentUser.role,
      participantGlobalRole: base?.participantGlobalRole || currentUser.globalRole,
      issueId: base?.issueId || roomData?.activeIssueId || undefined,
      confidence: updatedConfidence,
    };
    setVotes(prev => prev.map(v => v.participantId === currentUser.id ? { ...v, confidence: updatedConfidence } : v));
    pokerApi.saveVote(roomId, next).catch(err => {
      setVotes(prev => prev.map(v => v.participantId === currentUser.id ? { ...v, confidence: base?.confidence } : v));
      notifyError(err);
    });
  }, [currentUser, currentUserVote, currentUserConfidence, votes, roomData?.activeIssueId, roomId, notifyError]);

  // Envia reações flutuantes através da rota do proxy de WebSocket do Spring Boot
  const handleReact = useCallback((emoji: string) => {
    if (!currentUser) return;
    pokerApi.sendReaction(roomId, {
      uid: currentUser.id,
      emoji,
      nickname: currentUser.nickname,
      ts: new Date().toISOString(),
    }).catch(err => console.error(err));
  }, [currentUser, roomId]);

  const handleSetDecisionNote = useCallback((note: string) => {
    if (!roomData?.issuesQueue || !roomData.activeIssueId || !isCurrentUserFacilitator) return;
    const issueId = roomData.activeIssueId;
    const next = note.trim() || null;
    const pending = pendingNoteRef.current;
    const saved = roomData.issuesQueue.find(i => i.id === issueId)?.decisionNote || null;
    if (!pending && next === saved) return;
    if (pending) clearTimeout(pending.timer);
    pendingNoteRef.current = { issueId, note: next, timer: setTimeout(() => flushNoteRef.current(), 600) };
  }, [roomData, isCurrentUserFacilitator]);
  const flushNoteRef = useRef<() => void>(() => {});
  useEffect(() => {
    flushNoteRef.current = () => { if (pendingNoteRef.current && roomData) saveRoom(roomData).catch(notifyError); };
  });
  // Saiu da sala antes do instante de espera: grava já.
  useEffect(() => () => {
    if (pendingNoteRef.current) clearTimeout(pendingNoteRef.current.timer);
    flushNoteRef.current();
  }, []);

  // Qualquer participante presente pode escrever. Vai por endpoint próprio (merge no servidor),
  // não por saveOrUpdateRoom: salvar a sala inteira com uma cópia local desatualizada poderia
  // sobrescrever a fila do facilitador.
  // O id vem do campo: a tarefa da mesa pode ter mudado entre digitar e salvar.
  const handleUpdateRefinementNotes = useCallback((notes: { devNotes?: string; qaNotes?: string }, issueId: string) => {
    if (!issueId || !currentUser) return;
    pokerApi.updateIssueNotes(roomId, issueId, notes).catch(notifyError);
  }, [roomId, currentUser]);

  // Revelar: primeiro vira a chave da sala (é isso que libera os votos para todos); só então busca os votos
  // definitivos e grava a rodada, com id fixo por (tarefa, versão da sala) — clicar de novo, auto-reveal em
  // vários navegadores ou retry não duplicam a rodada no histórico.
  const revealingRef = useRef<string | null>(null);
  const handleReveal = useCallback(async () => {
    if (!participants || !votes || votes.length === 0 || !roomData || !isCurrentUserFacilitator) return;

    const revealKey = `${roomData.activeIssueId ?? 'topic'}:${roomData.version ?? 0}`;
    if (revealingRef.current === revealKey) return;
    revealingRef.current = revealKey;

    try {
      const savedRoom = await saveRoom({
        ...roomData,
        votesRevealed: true,
        selectiveRevotingRole: null
      });

      // Votos definitivos do servidor (em salas às cegas só agora vêm com o valor real).
      let finalVotes = votes;
      try {
        finalVotes = await pokerApi.getVotes(roomId);
        setVotes(finalVotes);
      } catch (e) {
        console.error('Falha ao reler os votos na revelação; usando os da tela:', e);
      }
      // Voto de outra tarefa que sobrou (limpeza que falhou) não entra na conta desta.
      const roundVotes = finalVotes.filter(v => !v.issueId || !roomData.activeIssueId || v.issueId === roomData.activeIssueId);

      // A mesma conta da mesa: "?" e café não viram consenso, e o resultado respeita as configurações da sala.
      const { avg, min, max, consensus } = summarizeRound(roundVotes, participants, roomData.deckType, {
        votingCargos: votingCargosOf(roomData.settings),
        tshirtEquivalents: roomData.settings?.tshirtEquivalents,
        roundingMode: resolveRoundingMode(roomData.settings?.roundingMode),
        maxHours: roomData.settings?.maxHours,
      });
      const stats: VotingRound['stats'] = { avg, min, max, consensus };

      const activeIssue = roomData.issuesQueue?.find(i => i.id === roomData.activeIssueId);
      const topicName = activeIssue?.title || roomData.currentTopic || 'Tópico não definido';

      const newRound: Partial<VotingRound> = {
        id: `${roomId}_${roomData.activeIssueId || 'topic'}_${savedRoom.version ?? Date.now()}`,
        roomId: roomId,
        topic: topicName,
        issueId: roomData.activeIssueId || undefined,
        deckType: roomData.deckType,
        votes: roundVotes,
        stats: stats,
        timestamp: new Date().toISOString(),
      };

      await pokerApi.saveRound(roomId, newRound);
    } catch (err) {
      // Permite tentar de novo (409, rede). Se a sala já virou "revelada" e só a rodada falhou, a revelação
      // vale e o aviso diz que o histórico não gravou.
      revealingRef.current = null;
      notifyError(err);
    }
  }, [participants, votes, roomData, isCurrentUserFacilitator, roomId, notifyError]);

  // Auto-revelar (opt-in do facilitador: sem a opção ligada as cartas só viram no clique em "Revelar").
  useEffect(() => {
    if (!roomData || !participants || !votes) return;
    if (shouldAutoReveal({
      settings: roomData.settings,
      isFacilitator: runsAutomations,
      votesRevealed: roomData.votesRevealed,
      activeIssueId: roomData.activeIssueId,
      participants,
      onlineIds: new Set(onlineParticipants.map(p => p.id)),
      votes,
    })) {
      handleReveal();
    }
  }, [roomData, participants, onlineParticipants, votes, runsAutomations, handleReveal]);

  // Trocar a tarefa da mesa ou reabrir uma votação revelada já limpa os votos no servidor, na mesma gravação. Só
  // resta limpar à parte quando a tarefa continua a mesma e os votos ainda estavam ocultos.
  const clearHiddenVotes = useCallback(async (nextActiveId: string | null | undefined) => {
    if (roomData && !roomData.votesRevealed && nextActiveId === roomData.activeIssueId) await pokerApi.clearVotes(roomId);
  }, [roomData, roomId]);

  const handleClear = useCallback(() => {
    if (!roomData || !isCurrentUserFacilitator) return;
    saveRoom({
      ...roomData,
      votesRevealed: false,
      selectiveRevotingRole: null
    }).then(() => clearHiddenVotes(roomData.activeIssueId)).catch(error => {
      console.error('Erro ao limpar votos:', error);
      if (error instanceof RoomConflictError) return;
      toast({
        title: 'Erro ao limpar votos',
        description: error instanceof Error ? error.message : 'Tente novamente.',
        variant: 'destructive',
      });
    });
  }, [roomData, isCurrentUserFacilitator, clearHiddenVotes, toast]);

  const handleSelectiveRevote = useCallback((targetCategory: string) => {
    if (!votes || !participants || !roomData || !isCurrentUserFacilitator) return;

    const targetUserIds = new Set(
      participants.filter(p => getParticipantCategory(p) === targetCategory).map(p => p.id)
    );

    // Os votos do papel saem antes de reabrir: com eles ainda lá, a revelação automática disparava de novo.
    const targets = votes.filter(vote => targetUserIds.has(vote.participantId));
    Promise.allSettled(targets.map(vote => pokerApi.removeVote(roomId, vote.participantId))).then(results => {
      const failed = results.filter(r => r.status === 'rejected').length;
      if (failed > 0) {
        throw new Error(`${plural(failed, 'voto não pôde', 'votos não puderam')} ser removido${failed === 1 ? '' : 's'}. Use "Revotar todos" ou tente novamente.`);
      }
      return saveRoom({
        ...roomData,
        votesRevealed: false,
        selectiveRevotingRole: targetCategory,
      });
    }).catch(error => {
      console.error('Erro ao revotar seletivamente:', error);
      if (error instanceof RoomConflictError) return;
      toast({
        title: 'Erro ao iniciar revotação',
        description: error instanceof Error ? error.message : 'Tente novamente.',
        variant: 'destructive',
      });
    });
  }, [votes, participants, roomData, isCurrentUserFacilitator, roomId, toast]);

  const handleAddIssue = useCallback((title: string, jiraLink?: string, type: Issue['type'] = 'dev', extraData?: Partial<Issue>) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    const newIssue: Issue = {
      id: generateId(),
      title,
      key: isValidJiraKey(title) ? title : null,
      jiraLink: jiraLink || '',
      status: 'pending',
      estimatedPoints: null,
      type,
      ...(extraData || {})
    };
    const currentQueue = roomData.issuesQueue || [];
    if (newIssue.key && currentQueue.some(i => (i.key || '').toUpperCase() === newIssue.key!.toUpperCase())) {
      toast({ title: 'Tarefa já está na fila', description: `${newIssue.key} já foi adicionada.` });
      return;
    }
    const newQueue = [...currentQueue, newIssue];
    const updates: Partial<Room> = { ...roomData, issuesQueue: newQueue };

    if (!roomData.activeIssueId || currentQueue.length === 0) {
      newIssue.status = 'active';
      updates.activeIssueId = newIssue.id;
    }

    saveRoom(updates).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, toast]);

  // Devolve quantas tarefas realmente entraram (duplicadas — na fila ou no próprio lote — ficam de fora),
  // para o aviso de importação não contar o que foi descartado. Resolve só depois de gravar e rejeita se falhar
  // (o erro já sai avisado daqui).
  const handleBulkAddIssues = useCallback(async (items: Partial<Issue>[]): Promise<number> => {
    if (!roomData || !isCurrentUserFacilitator) return 0;

    const currentQueue = roomData.issuesQueue || [];
    const seenKeys = new Set(currentQueue.map(i => (i.key || '').toUpperCase()).filter(Boolean));

    const newIssues: Issue[] = items
      .filter(item => {
        const key = item.key || (isValidJiraKey(item.title || '') ? item.title : null);
        if (!key) return true;
        const normalized = key.toUpperCase();
        if (seenKeys.has(normalized)) return false;
        seenKeys.add(normalized);
        return true;
      })
      .map(item => ({
        id: generateId(),
        title: item.title || 'Sem Título',
        key: item.key || (isValidJiraKey(item.title || '') ? item.title : null),
        jiraLink: item.jiraLink || '',
        status: 'pending',
        estimatedPoints: null,
        type: item.type || 'dev',
        description: item.description || '',
        jiraType: item.jiraType || '',
        jiraStatus: item.jiraStatus || '',
        jiraPriority: item.jiraPriority || '',
        jiraAssignee: item.jiraAssignee || '',
        jiraUpdated: item.jiraUpdated || '',
        jiraLabels: item.jiraLabels || [],
        acceptanceCriteria: item.acceptanceCriteria || '',
        jiraPoints: item.jiraPoints || '',
      }));

    if (newIssues.length === 0) return 0;

    const newQueue = [...currentQueue, ...newIssues];
    const updates: Partial<Room> = { ...roomData, issuesQueue: newQueue };

    if (!roomData.activeIssueId || currentQueue.length === 0) {
      if (newIssues.length > 0) {
        newIssues[0].status = 'active';
        updates.activeIssueId = newIssues[0].id;
      }
    }

    try {
      await saveRoom(updates);
    } catch (err) {
      notifyError(err);
      throw err;
    }
    return newIssues.length;
  }, [roomData, isCurrentUserFacilitator, notifyError]);

  // Grava a estimativa final no item de trabalho (Jira/backlog). Só valores numéricos (camiseta "M" ou "?"
  // viraria null), com a falha avisada — antes o toast dizia que salvou mesmo quando não gravou.
  const syncEstimateToWorkItem = useCallback(async (issueKey: string, points: string) => {
    const value = Number(points);
    if (!roomData || points.trim() === '' || !Number.isFinite(value)) return;
    const issueProjectKey = issueKey.includes('-') ? issueKey.split('-')[0].toUpperCase() : '';
    const targetSquad = (roomData.team && roomData.team !== 'Squad Geral' && roomData.team !== 'Geral')
      ? roomData.team
      : (issueProjectKey || activeSquadId);
    if (!targetSquad) return;
    try {
      const url = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api'}/work-items/${encodeURIComponent(targetSquad)}/${encodeURIComponent(issueKey)}/estimate`;
      const res = await authFetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points_estimated: value })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      console.error('Erro ao salvar pontos no backend', err);
      toast({
        title: `Estimativa não gravada em ${issueKey}`,
        description: 'A sala guardou o valor, mas o item de trabalho não foi atualizado. Ajuste manualmente.',
        variant: 'destructive',
      });
    }
  }, [roomData, activeSquadId, toast]);

  // Depois de a sala guardar a estimativa de uma tarefa: item de trabalho e rodada do histórico. Vale para o "Salvar"
  // e para a troca de tarefa pela fila com os votos já revelados.
  const recordEstimate = useCallback((issueId: string, est: { points: string; devPoints?: string; qaPoints?: string; rolePoints?: Record<string, string> }) => {
    const key = roomData?.issuesQueue?.find(i => i.id === issueId)?.key;
    if (key) void syncEstimateToWorkItem(key, est.points);
    // A rodada de votação mais recente desta tarefa (pulada/cancelada não é rodada de estimativa).
    const lastRound = votingRounds.find(r => r.issueId === issueId && !r.skipped && !r.cancelled);
    if (!lastRound) return;
    pokerApi.saveRound(roomId, {
      ...lastRound,
      stats: { ...lastRound.stats, avg: est.points },
      devPoints: est.devPoints || undefined,
      qaPoints: est.qaPoints || undefined,
      rolePoints: est.rolePoints,
    }).catch(console.error);
  }, [roomData, votingRounds, roomId, syncEstimateToWorkItem]);

  const handleSelectIssue = useCallback((issueId: string, autoSavePoints?: { points: string; devPoints?: string; qaPoints?: string; rolePoints?: Record<string, string> }) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;
    
    let newQueue = [...roomData.issuesQueue];

    if (autoSavePoints && roomData.activeIssueId) {
      newQueue = newQueue.map(i => {
        if (i.id === roomData.activeIssueId) {
          return {
            ...i,
            status: 'completed' as const,
            estimatedPoints: autoSavePoints.points,
            devPoints: autoSavePoints.devPoints || null,
            qaPoints: autoSavePoints.qaPoints || null,
            rolePoints: autoSavePoints.rolePoints || null,
            parked: false,
          };
        }
        return i;
      });
    }

    newQueue = newQueue.map(i => {
      if (i.id === issueId) return { ...i, status: 'active' as const, startedAt: null };
      if (i.status === 'active' && i.id !== issueId) return { ...i, status: 'pending' as const };
      return i;
    });

    const targetIssue = newQueue.find(i => i.id === issueId);

    saveRoom({
      ...roomData,
      activeIssueId: issueId,
      currentTopic: targetIssue?.title || roomData.currentTopic,
      issuesQueue: newQueue,
      votesRevealed: false,
      selectiveRevotingRole: null,
      sessionEndedAt: undefined,
    }).then(() => {
      clearHiddenVotes(issueId).catch(notifyError);
      if (autoSavePoints && roomData.activeIssueId) recordEstimate(roomData.activeIssueId, autoSavePoints);
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, clearHiddenVotes, recordEstimate, notifyError]);

  const handleRevoteIssue = useCallback((issueId: string) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const newQueue = roomData.issuesQueue.map((i) => {
      if (i.id === issueId) {
        return {
          ...i,
          status: 'active',
          estimatedPoints: null,
          devPoints: null,
          qaPoints: null,
          rolePoints: null,
          skipped: false,
          note: null,
          startedAt: null,
        } as Issue;
      }
      if (i.status === 'active') {
        return { ...i, status: 'pending' } as Issue;
      }
      return i;
    });

    const targetIssue = newQueue.find(i => i.id === issueId);

    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: issueId,
      currentTopic: targetIssue?.title || roomData.currentTopic,
      votesRevealed: false,
      selectiveRevotingRole: null,
      sessionEndedAt: undefined,
    }).then(() => {
      clearHiddenVotes(issueId).catch(notifyError);
      toast({ title: "Tarefa reaberta para votação" });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast]);

  const handleDeleteIssue = useCallback((issueId: string) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const isDeletingActive = issueId === roomData.activeIssueId;
    const newQueue = roomData.issuesQueue.filter(i => i.id !== issueId);

    let nextActiveId = roomData.activeIssueId;

    if (isDeletingActive) {
      const nextPendingIdx = newQueue.findIndex(i => i.status === 'pending');
      if (nextPendingIdx !== -1) {
        // cópia: mutar o objeto de roomData deixava a tela diferente do servidor se o save falhasse
        newQueue[nextPendingIdx] = { ...newQueue[nextPendingIdx], status: 'active' };
        nextActiveId = newQueue[nextPendingIdx].id;
      } else {
        nextActiveId = null;
      }
    }

    const nextActive = newQueue.find(i => i.id === nextActiveId);

    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextActiveId,
      currentTopic: nextActive?.title || roomData.currentTopic,
      votesRevealed: isDeletingActive ? false : roomData.votesRevealed,
      selectiveRevotingRole: isDeletingActive ? null : roomData.selectiveRevotingRole
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId]);

  const buildSessionClosure = useCallback((newQueue: Issue[]): Partial<Room> => {
    const rounds = votingRounds || [];
    const sessionEnd = new Date().toISOString();

    const firstVoteMs = rounds
      .flatMap(r => (r.votes || []).map(v => new Date(v.timestamp).getTime()))
      .filter(t => !isNaN(t))
      .sort((a, b) => a - b)[0];
    const sessionStart =
      roomData?.sessionStartedAt ||
      (firstVoteMs ? new Date(firstVoteMs).toISOString() : sessionEnd);

    const breakdown = computeSessionBreakdown(newQueue, rounds);
    const timing = computeTopicTiming(rounds, newQueue, sessionStart);

    const activeMins = timing.reduce((s, r) => s + r.mins, 0);
    const idleMins = timing.reduce((s, r) => s + r.idleMins, 0);
    const rawMins = Math.max(
      0,
      Math.round((new Date(sessionEnd).getTime() - new Date(sessionStart).getTime()) / 60000)
    );
    const durationMins = activeMins > 0 ? activeMins : rawMins;

    const estimatedIssues = newQueue.filter(i => !i.skipped && !i.cancelled && i.status === 'completed');
    const skippedIssues = newQueue.filter(i => i.skipped && !i.cancelled);
    const cancelledIssues = newQueue.filter(i => i.cancelled);
    const parkedIssues = newQueue.filter(i => (i.parkCount || 0) > 0);
    const untouchedIssues = newQueue.filter(i => !i.skipped && !i.cancelled && i.status !== 'completed');

    const totalPoints = estimatedIssues.reduce((acc, issue) => {
      const p = parseFloat(issue.estimatedPoints || '0');
      return acc + (isNaN(p) ? 0 : p);
    }, 0);

    return {
      sessionStartedAt: sessionStart,
      sessionEndedAt: sessionEnd,
      summary: {
        estimatedTasks: estimatedIssues.map(i => ({ title: i.title, points: i.estimatedPoints })),
        skippedTasks: skippedIssues.map(i => ({ title: i.title, note: i.note || null })),
        cancelledTasks: cancelledIssues.map(i => ({ title: i.title, note: i.note || null })),
        parkedTasks: parkedIssues.map(i => ({
          title: i.title,
          note: i.parkedNote || null,
          times: i.parkCount || 0,
          resolved: i.status === 'completed' && !i.skipped && !i.cancelled,
        })),
        untouchedTasks: untouchedIssues.map(i => ({ title: i.title })),
        breakdown,
        stats: {
          totalTopics: breakdown.estimated,
          discussedTopics: breakdown.discussed,
          skippedTopics: breakdown.skipped,
          cancelledTopics: breakdown.cancelled,
          parkedTopics: breakdown.parked,
          untouchedTopics: breakdown.untouched,
          totalPoints,
          durationStr: `${durationMins} min`,
          idleStr: idleMins > 0 ? `${idleMins} min` : null,
          avgTimePerTopic:
            breakdown.discussed > 0
              ? `${(durationMins / breakdown.discussed).toFixed(1)} min/item`
              : '0 min/item',
        },
      },
    };
  }, [roomData?.sessionStartedAt, votingRounds]);

  const handleCompleteIssue = useCallback((points: string, devPoints?: string, qaPoints?: string, rolePoints?: Record<string, string>) => {
    if (!roomData || !roomData.issuesQueue || !roomData.activeIssueId || !isCurrentUserFacilitator) return;

    const currentIndex = roomData.issuesQueue.findIndex(i => i.id === roomData.activeIssueId);
    if (currentIndex === -1) return;

    const newQueue = [...roomData.issuesQueue];
    newQueue[currentIndex] = {
      ...newQueue[currentIndex],
      status: 'completed',
      estimatedPoints: points,
      devPoints: devPoints || null,
      qaPoints: qaPoints || null,
      rolePoints: rolePoints || null,
      parked: false,
    };

    let nextIssueId: string | null = null;
    let nextIndex = newQueue.findIndex((i, idx) => idx > currentIndex && i.status === 'pending');
    if (nextIndex === -1) {
      nextIndex = newQueue.findIndex(i => i.status === 'pending');
    }

    if (nextIndex !== -1) {
      newQueue[nextIndex] = { ...newQueue[nextIndex], status: 'active' };
      nextIssueId = newQueue[nextIndex].id;
    }

    const nextIssue = newQueue.find(i => i.id === nextIssueId);

    let updates: Partial<Room> = {
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextIssueId,
      currentTopic: nextIssue?.title || roomData.currentTopic,
      votesRevealed: false,
      selectiveRevotingRole: null,
    };

    if (!nextIssueId) {
      updates = { ...updates, ...buildSessionClosure(newQueue) };
    }

    saveRoom(updates).then(() => {
      recordEstimate(roomData.activeIssueId!, { points, devPoints, qaPoints, rolePoints });
      toast({ title: "Estimativa Salva!" });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, buildSessionClosure, toast, recordEstimate, notifyError]);

  // Com `estimate`, a tarefa revelada na mesa é salva na mesma gravação do encerramento.
  const handleFinishSession = useCallback((estimate?: { points: string; devPoints?: string; qaPoints?: string; rolePoints?: Record<string, string> }) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    const savedId = estimate ? roomData.activeIssueId : null;
    const newQueue = (roomData.issuesQueue || []).map((i): Issue => {
      if (estimate && i.id === savedId) {
        return {
          ...i,
          status: 'completed',
          estimatedPoints: estimate.points,
          devPoints: estimate.devPoints || null,
          qaPoints: estimate.qaPoints || null,
          rolePoints: estimate.rolePoints || null,
          parked: false,
        };
      }
      return i.status === 'active' ? { ...i, status: 'pending', startedAt: null } : i;
    });
    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: null,
      currentTopic: '',
      votesRevealed: false,
      selectiveRevotingRole: null,
      ...buildSessionClosure(newQueue),
    }).then(() => {
      if (estimate && savedId) recordEstimate(savedId, estimate);
      const pendentes = newQueue.filter(i => !i.skipped && !i.cancelled && i.status !== 'completed').length;
      toast({
        title: 'Refinamento encerrado',
        description: pendentes > 0
          ? `${plural(pendentes, 'tarefa ficou', 'tarefas ficaram')} sem estimativa no relatório.`
          : 'Relatório da sessão disponível.',
      });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, buildSessionClosure, recordEstimate, notifyError, toast]);

  const handleParkIssue = useCallback((note: string) => {
    if (!roomData || !roomData.issuesQueue || !roomData.activeIssueId || !isCurrentUserFacilitator) return;
    const currentId = roomData.activeIssueId;
    const current = roomData.issuesQueue.find(i => i.id === currentId);
    if (!current) return;

    const rest = roomData.issuesQueue.filter(i => i.id !== currentId);
    
    // Procura primeiro a próxima tarefa pendente não-adiada
    let nextPending = rest.find(i => i.status === 'pending' && !i.parked);
    // Se não houver não-adiada, procura qualquer pendente
    if (!nextPending) {
      nextPending = rest.find(i => i.status === 'pending');
    }

    const parked: Issue = {
      ...current,
      status: 'pending',
      parked: true,
      parkCount: (current.parkCount || 0) + 1,
      parkedNote: note.trim() || null,
      startedAt: null,
      estimatedPoints: null,
      devPoints: null,
      qaPoints: null,
      rolePoints: null,
    };

    const newQueue = rest.map(i => (nextPending && i.id === nextPending.id ? { ...i, status: 'active' as const } : i));
    newQueue.push(parked);

    const nextActiveId = nextPending ? nextPending.id : null;
    const nextTopic = nextPending ? nextPending.title : '';

    let updates: Partial<Room> = {
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextActiveId,
      currentTopic: nextTopic,
      votesRevealed: false,
      selectiveRevotingRole: null,
    };

    if (!nextActiveId) {
      updates = { ...updates, ...buildSessionClosure(newQueue) };
    }

    saveRoom(updates).then(() => {
      toast({ title: 'Tarefa adiada', description: 'Volta para o fim da fila para revisitar.' });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast, buildSessionClosure]);

  const handleSkipIssue = useCallback((note: string) => {
    if (!roomData || !roomData.issuesQueue || !roomData.activeIssueId || !isCurrentUserFacilitator) return;

    const currentIndex = roomData.issuesQueue.findIndex(i => i.id === roomData.activeIssueId);
    if (currentIndex === -1) return;

    const skippedIssue = roomData.issuesQueue[currentIndex];
    const newQueue = [...roomData.issuesQueue];
    newQueue[currentIndex] = {
      ...newQueue[currentIndex],
      status: 'completed',
      estimatedPoints: null,
      skipped: true,
      note: note.trim() || null,
    };

    let nextIssueId: string | null = null;
    let nextIndex = newQueue.findIndex((i, idx) => idx > currentIndex && i.status === 'pending');
    if (nextIndex === -1) {
      nextIndex = newQueue.findIndex(i => i.status === 'pending');
    }

    if (nextIndex !== -1) {
      newQueue[nextIndex] = { ...newQueue[nextIndex], status: 'active' };
      nextIssueId = newQueue[nextIndex].id;
    }

    const nextIssue = newQueue.find(i => i.id === nextIssueId);

    const skippedRound: Partial<VotingRound> = {
      roomId,
      topic: skippedIssue.title,
      issueId: roomData.activeIssueId || undefined,
      deckType: roomData.deckType,
      votes: [],
      stats: { avg: 'N/A', min: 'N/A', max: 'N/A', consensus: false },
      timestamp: new Date().toISOString(),
      skipped: true,
      note: note.trim() || null,
    };

    let updates: Partial<Room> = {
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextIssueId,
      currentTopic: nextIssue?.title || roomData.currentTopic,
      votesRevealed: false,
      selectiveRevotingRole: null,
    };

    if (!nextIssueId) {
      updates = { ...updates, ...buildSessionClosure(newQueue) };
    }

    // A sala é gravada primeiro: se ela falhar (409) nada fica pela metade, e a rodada pulada leva id fixo
    // (tarefa + versão), então repetir a ação não duplica o histórico.
    saveRoom(updates).then(async (savedRoom) => {
      toast({ title: "Tópico Pulado", description: "O tópico foi removido da estimativa." });
      await pokerApi.saveRound(roomId, {
        ...skippedRound,
        id: `${roomId}_${skippedIssue.id}_skipped_${savedRoom.version ?? Date.now()}`,
      });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast, buildSessionClosure]);

  const handleUnskipIssue = useCallback((issueId: string) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const newQueue = roomData.issuesQueue.map((i) => {
      if (i.id === issueId) {
        return {
          ...i,
          status: 'active',
          skipped: false,
          note: null,
          estimatedPoints: null,
          startedAt: null,
        } as Issue;
      }
      if (i.status === 'active') {
        return { ...i, status: 'pending' } as Issue;
      }
      return i;
    });

    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: issueId,
      votesRevealed: false,
      selectiveRevotingRole: null,
      sessionEndedAt: undefined,
    }).then(() => {
      clearHiddenVotes(issueId).catch(notifyError);
      toast({ title: "Tópico Retornado", description: "O tópico voltou para a mesa de votação." });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast]);

  const handleCancelIssue = useCallback((issueId: string, note?: string) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const targetIssueId: string | null = issueId;
    const noteText = note || '';

    if (!targetIssueId) return;

    const issueIdToCancel = targetIssueId;
    const currentIndex = roomData.issuesQueue.findIndex(i => i.id === issueIdToCancel);
    if (currentIndex === -1) return;

    const cancelledIssue = roomData.issuesQueue[currentIndex];
    const isTargetActive = issueIdToCancel === roomData.activeIssueId;
    const newQueue = [...roomData.issuesQueue];
    newQueue[currentIndex] = {
      ...newQueue[currentIndex],
      status: 'completed',
      estimatedPoints: null,
      cancelled: true,
      skipped: false,
      note: noteText.trim() || null,
    };

    let nextIssueId: string | null = roomData.activeIssueId;

    if (isTargetActive) {
      nextIssueId = null;
      let nextIndex = newQueue.findIndex((i, idx) => idx > currentIndex && i.status === 'pending');
      if (nextIndex === -1) {
        nextIndex = newQueue.findIndex(i => i.status === 'pending');
      }
      if (nextIndex !== -1) {
        newQueue[nextIndex] = { ...newQueue[nextIndex], status: 'active' };
        nextIssueId = newQueue[nextIndex].id;
      }
    }

    const nextIssue = newQueue.find(i => i.id === nextIssueId);

    const cancelledRound: Partial<VotingRound> = {
      roomId,
      topic: cancelledIssue.title,
      issueId: issueIdToCancel,
      deckType: roomData.deckType,
      votes: [],
      stats: { avg: 'N/A', min: 'N/A', max: 'N/A', consensus: false },
      timestamp: new Date().toISOString(),
      cancelled: true,
      note: noteText.trim() || null,
    };

    let updates: Partial<Room> = {
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextIssueId,
      currentTopic: nextIssue?.title || (isTargetActive ? '' : roomData.currentTopic),
      votesRevealed: isTargetActive ? false : roomData.votesRevealed,
      selectiveRevotingRole: isTargetActive ? null : roomData.selectiveRevotingRole,
    };

    if (!nextIssueId) {
      updates = { ...updates, ...buildSessionClosure(newQueue) };
    }

    // Mesma ordem do pulo: sala primeiro, rodada com id fixo depois.
    saveRoom(updates).then(async (savedRoom) => {
      toast({ title: "Tarefa Cancelada", description: "A tarefa foi marcada como cancelada no refinamento." });
      await pokerApi.saveRound(roomId, {
        ...cancelledRound,
        id: `${roomId}_${issueIdToCancel}_cancelled_${savedRoom.version ?? Date.now()}`,
      });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast, buildSessionClosure]);

  const handleUncancelIssue = useCallback((issueId: string) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const hasActive = !!roomData.activeIssueId && roomData.issuesQueue.some(i => i.id === roomData.activeIssueId && i.status === 'active');

    const newQueue = roomData.issuesQueue.map((i) => {
      if (i.id === issueId) {
        return {
          ...i,
          status: hasActive ? 'pending' : 'active',
          cancelled: false,
          skipped: false,
          note: null,
          estimatedPoints: null,
          startedAt: null,
        } as Issue;
      }
      return i;
    });

    const nextActiveId = hasActive ? roomData.activeIssueId : issueId;
    const activeIssue = newQueue.find(i => i.id === nextActiveId);

    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      activeIssueId: nextActiveId,
      currentTopic: activeIssue?.title || roomData.currentTopic,
      votesRevealed: hasActive ? roomData.votesRevealed : false,
      selectiveRevotingRole: hasActive ? roomData.selectiveRevotingRole : null,
      sessionEndedAt: undefined,
    }).then(() => {
      if (!hasActive) clearHiddenVotes(nextActiveId).catch(notifyError);
      toast({ title: "Tarefa Reativada", description: "A tarefa voltou para o refinamento." });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId, toast]);

  // Sala assíncrona: um voto por (participante, tarefa). O servidor monta o id room_participant_issue.
  const handleAsyncVote = useCallback((issueId: string, voteValue: string) => {
    if (!currentUser || !roomData) return;
    if (!canParticipantVote(currentUser, votingCargosOf(roomData.settings))) return;
    if ((roomData.revealedIssues || []).includes(issueId)) return;

    const isMine = (v: Vote) => v.participantId === currentUser.id && v.issueId === issueId;
    const previous = votes.find(isMine);
    const restore = () => setVotes(prev => {
      const rest = prev.filter(v => !isMine(v));
      return previous ? [...rest, previous] : rest;
    });

    if (voteValue === previous?.value) {
      setVotes(prev => prev.filter(v => !isMine(v)));
      pokerApi.removeVote(roomId, currentUser.id, issueId).catch(err => { restore(); notifyError(err); });
      return;
    }

    const newVote: Partial<Vote> = {
      id: `${roomId}_${currentUser.id}_${issueId}`,
      participantId: currentUser.id,
      roomId: roomId,
      value: voteValue,
      timestamp: new Date().toISOString(),
      issueId: issueId,
      participantNickname: currentUser.nickname,
      participantRole: currentUser.role,
      participantGlobalRole: currentUser.globalRole,
    };
    setVotes(prev => [...prev.filter(v => !isMine(v)), newVote as Vote]);
    pokerApi.saveVote(roomId, newVote)
      .then(saved => setVotes(prev => prev.map(v => (v.id === saved.id ? saved : v))))
      .catch(err => { restore(); notifyError(err); });
  }, [currentUser, votes, roomId, roomData, notifyError]);

  const handleAsyncReveal = useCallback((issueId: string) => {
    if (!isCurrentUserFacilitator || !roomData) return;
    const currentRevealed = roomData.revealedIssues || [];
    if (!currentRevealed.includes(issueId)) {
      saveRoom({
        ...roomData,
        revealedIssues: [...currentRevealed, issueId]
      }).catch(console.error);
    }
  }, [isCurrentUserFacilitator, roomData]);

  const removeAsyncVotes = useCallback(async (issueId: string) => {
    const issueVotes = (votes || []).filter(v => v.issueId === issueId);
    const results = await Promise.allSettled(issueVotes.map(vote => pokerApi.removeVote(roomId, vote.participantId, issueId)));
    if (results.some(r => r.status === 'rejected')) {
      throw new Error('Alguns votos não puderam ser removidos. Tente novamente.');
    }
  }, [votes, roomId]);

  const handleAsyncClear = useCallback((issueId: string) => {
    if (!isCurrentUserFacilitator || !roomData || !votes) return;
    const newRevealed = (roomData.revealedIssues || []).filter(id => id !== issueId);
    
    saveRoom({
      ...roomData,
      revealedIssues: newRevealed
    }).then(() => removeAsyncVotes(issueId)).catch(error => {
      console.error('Erro ao limpar votos assíncronos:', error);
      if (error instanceof RoomConflictError) return;
      toast({
        title: 'Erro ao limpar votos',
        description: 'Tente novamente.',
        variant: 'destructive',
      });
    });
  }, [isCurrentUserFacilitator, roomData, votes, removeAsyncVotes, toast]);

  const handleAsyncCompleteIssue = useCallback((issueId: string, points: string, devPoints?: string, qaPoints?: string, rolePoints?: Record<string, string>) => {
    if (!roomData || !roomData.issuesQueue || !isCurrentUserFacilitator) return;

    const currentIndex = roomData.issuesQueue.findIndex(i => i.id === issueId);
    if (currentIndex === -1) return;

    const newQueue = [...roomData.issuesQueue];
    newQueue[currentIndex] = {
      ...newQueue[currentIndex],
      status: 'completed',
      estimatedPoints: points,
      devPoints: devPoints || null,
      qaPoints: qaPoints || null,
      rolePoints: rolePoints || null
    };

    // Estimativa e fim da revelação numa gravação só: a segunda, com a versão antiga da sala, dava sempre 409.
    saveRoom({
      ...roomData,
      issuesQueue: newQueue,
      revealedIssues: (roomData.revealedIssues || []).filter(id => id !== issueId),
    }).then(() => {
      const activeIssue = roomData.issuesQueue![currentIndex];
      if (activeIssue && activeIssue.key) {
        syncEstimateToWorkItem(activeIssue.key, points);
      }

      removeAsyncVotes(issueId).catch(notifyError);
      toast({ title: "Estimativa Consolidada!" });
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, removeAsyncVotes, toast, syncEstimateToWorkItem, notifyError]);

  const handleSetTopic = useCallback((topic: string) => {
    if (!isCurrentUserFacilitator || !roomData) return;
    
    const updates: Partial<Room> = { ...roomData };
    if (roomData.activeIssueId && roomData.issuesQueue) {
      const newQueue = roomData.issuesQueue.map(i => 
        i.id === roomData.activeIssueId ? { ...i, title: topic } : i
      );
      updates.issuesQueue = newQueue;
      updates.votesRevealed = false;
    } else {
      updates.currentTopic = topic;
      updates.votesRevealed = false;
    }

    saveRoom(updates).then(() => clearHiddenVotes(roomData.activeIssueId)).catch(error => {
      console.error('Erro ao trocar de tópico:', error);
      toast({
        title: 'Erro ao trocar de tópico',
        description: 'Tente novamente.',
        variant: 'destructive',
      });
    });
  }, [isCurrentUserFacilitator, roomData, clearHiddenVotes, toast]);

  const handleSetDeck = useCallback((newDeck: DeckType) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    saveRoom({
      ...roomData,
      deckType: newDeck,
      referenceBaseline: null,
      votesRevealed: false,
      selectiveRevotingRole: null
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, roomId]);

  const handleSetReference = useCallback((issueId: string | null) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    if (!issueId) {
      saveRoom({ ...roomData, referenceBaseline: null }).catch(notifyError);
      return;
    }
    const issue = roomData.issuesQueue?.find(i => i.id === issueId);
    if (!issue || issue.status !== 'completed' || issue.skipped || !issue.estimatedPoints) return;
    saveRoom({
      ...roomData,
      referenceBaseline: {
        issueId: issue.id,
        key: issue.key || null,
        title: issue.title,
        display: formatBaselineDisplay(issue.estimatedPoints, roomData.deckType),
        deckType: roomData.deckType,
      },
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator]);

  const handleRemoveParticipant = useCallback((participantId: string) => {
    if (!isCurrentUserFacilitator || !roomData) return;

    pokerApi.leaveRoom(roomId, participantId).then(() => {
      const currentParticipantIds = roomData.participantIds || [];
      return saveRoom({
        ...roomData,
        participantIds: currentParticipantIds.filter(id => id !== participantId)
      });
    }).catch(notifyError);
  }, [isCurrentUserFacilitator, roomId, roomData, notifyError]);

  const handleClaimFacilitator = useCallback(async () => {
    if (!roomData || !session || !participants) return;
    if (currentUser?.role === 'spectator') {
      toast({ title: 'Espectadores não podem assumir a sala', variant: 'destructive' });
      return;
    }

    try {
      await saveRoom({
        ...roomData,
        creatorId: session.id
      });

      const p = participants.find(part => part.id === session.id);
      if (p) {
        await pokerApi.joinRoom(roomId, {
          ...p,
          isFacilitator: true,
          role: 'organizador'
        });
      }

      toast({
        title: "Controle assumido",
        description: `${userProfile?.name} agora é o organizador da sala.`,
      });

      const staleFacilitators = participants.filter(p => p.id !== session.id && (p.isFacilitator || p.role === 'organizador'));
      staleFacilitators.forEach(p => {
        pokerApi.joinRoom(roomId, { ...p, isFacilitator: false, role: 'dev' }).catch(console.error);
      });
      reloadRoomData();
    } catch (error) {
      console.error("Erro ao assumir controle:", error);
      toast({
        title: "Erro ao assumir controle",
        // Nunca o texto técnico do servidor ("Falha ao salvar a sala (HTTP 403...)").
        description: error instanceof Error && /HTTP 403/.test(error.message)
          ? "O organizador ainda está na sala. Só dá para assumir o controle quando ele estiver ausente; peça a ele para repassar."
          : "Não foi possível assumir o controle agora. Se o organizador ainda estiver na sala, peça a ele para repassar o controle.",
        variant: "destructive"
      });
    }
  }, [roomData, session, participants, userProfile, currentUser?.role, toast, reloadRoomData, roomId]);

  const handleLeaveRoom = useCallback(() => {
    if (!currentUser) return;
    pokerApi.leaveRoom(roomId, currentUser.id).then(() => {
      // sem o voto a pessoa não fica como "participante ausente" na rodada em andamento
      // (na assíncrona não: sem a tarefa, o servidor apagaria os votos da pessoa em todas elas)
      if (roomData?.mode !== 'async') pokerApi.removeVote(roomId, currentUser.id).catch(() => { /* já revelado: o voto fica como fato */ });
      router.push('/');
    }).catch(notifyError);
  }, [currentUser, roomData?.mode, roomId, router, notifyError]);

  const handleSetTimerDuration = useCallback((duration: number) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    saveRoom({
      ...roomData,
      timer: { status: 'stopped', initialDuration: duration, remainingOnPause: duration, endTime: null }
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator]);

  const handleStartTimer = useCallback((duration: number) => {
    if (!roomData || !isCurrentUserFacilitator) return;
    const serverNow = Date.now() + clockOffset;
    saveRoom({
      ...roomData,
      timer: { status: 'running', endTime: serverNow + duration * 1000, initialDuration: duration, remainingOnPause: duration }
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, clockOffset]);

  const handlePauseTimer = useCallback(() => {
    if (!roomData?.timer?.endTime || !isCurrentUserFacilitator) return;
    const serverNow = Date.now() + clockOffset;
    const remaining = Math.max(0, Math.round((Number(roomData.timer.endTime) - serverNow) / 1000));
    saveRoom({
      ...roomData,
      timer: { ...roomData.timer, status: 'paused', remainingOnPause: remaining }
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, clockOffset]);

  const handleResumeTimer = useCallback(() => {
    if (!roomData?.timer || !isCurrentUserFacilitator) return;
    const serverNow = Date.now() + clockOffset;
    saveRoom({
      ...roomData,
      timer: { ...roomData.timer, status: 'running', endTime: serverNow + roomData.timer.remainingOnPause * 1000 }
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator, clockOffset]);

  const handleResetTimer = useCallback(() => {
    if (!roomData?.timer || !isCurrentUserFacilitator) return;
    saveRoom({
      ...roomData,
      timer: { ...roomData.timer, status: 'stopped', endTime: null, remainingOnPause: roomData.timer.initialDuration }
    }).catch(notifyError);
  }, [roomData, isCurrentUserFacilitator]);

  const handleSendMessage = useCallback((text: string, kind: string, channelId: string) => {
    if (!currentUser) return;
    const newMsg = {
      id: generateId(),
      roomId,
      channelId,
      senderId: currentUser.id,
      senderName: currentUser.nickname,
      senderCategory: currentUser.globalRole,
      text,
      kind,
      ts: new Date().toISOString(),
    };
    pokerApi.sendChatMessage(roomId, newMsg).catch(err => console.error("Erro ao enviar mensagem:", err));
  }, [currentUser, roomId]);

  const handleDeleteMessage = useCallback((messageId: string, channelId: string) => {
    pokerApi.deleteChatMessage(roomId, messageId).catch(err => console.error("Erro ao apagar mensagem:", err));
  }, [roomId]);

  const stableSendMessage = useStableCallback(handleSendMessage);
  const stableDeleteMessage = useStableCallback(handleDeleteMessage);

  const stableVote = useStableCallback(handleVote);
  const stableSetConfidence = useStableCallback(handleSetConfidence);
  const stableSetDecisionNote = useStableCallback(handleSetDecisionNote);
  const stableUpdateRefinementNotes = useStableCallback(handleUpdateRefinementNotes);
  const stableReact = useStableCallback(handleReact);
  const stableReveal = useStableCallback(handleReveal);
  const stableClear = useStableCallback(handleClear);
  const stableSelectiveRevote = useStableCallback(handleSelectiveRevote);
  const stableSetDeck = useStableCallback(handleSetDeck);
  const stableSetReference = useStableCallback(handleSetReference);
  const stableRemoveParticipant = useStableCallback(handleRemoveParticipant);
  const stableUpdateParticipantRole = useStableCallback(handleUpdateParticipantRole);
  const stableSetTopic = useStableCallback(handleSetTopic);
  const stableSetTimerDuration = useStableCallback(handleSetTimerDuration);
  const stableStartTimer = useStableCallback(handleStartTimer);
  const stablePauseTimer = useStableCallback(handlePauseTimer);
  const stableResumeTimer = useStableCallback(handleResumeTimer);
  const stableResetTimer = useStableCallback(handleResetTimer);
  const stableLeaveRoom = useStableCallback(handleLeaveRoom);
  const stableSetIsSoundEnabled = useStableCallback(handleSetIsSoundEnabled);
  const stableAddIssue = useStableCallback(handleAddIssue);
  const stableBulkAddIssues = useStableCallback(handleBulkAddIssues);
  const stableSelectIssue = useStableCallback(handleSelectIssue);
  const stableDeleteIssue = useStableCallback(handleDeleteIssue);
  const stableCompleteIssue = useStableCallback(handleCompleteIssue);
  const stableSkipIssue = useStableCallback(handleSkipIssue);
  const stableParkIssue = useStableCallback(handleParkIssue);
  const stableCancelIssue = useStableCallback(handleCancelIssue);
  const stableStartSession = useStableCallback(handleStartSession);
  const stableFinishSession = useStableCallback(handleFinishSession);
  const stableUnskipIssue = useStableCallback(handleUnskipIssue);
  const stableUncancelIssue = useStableCallback(handleUncancelIssue);
  const stableRevoteIssue = useStableCallback(handleRevoteIssue);
  const stableUpdateSettings = useStableCallback(handleUpdateSettings);
  const stableClaimFacilitator = useStableCallback(handleClaimFacilitator);
  const stableOpenFeedback = useStableCallback(handleOpenFeedback);
  const stableOpenRetro = useStableCallback(handleOpenRetro);
  const stableAsyncVote = useStableCallback(handleAsyncVote);
  const stableAsyncReveal = useStableCallback(handleAsyncReveal);
  const stableAsyncClear = useStableCallback(handleAsyncClear);
  const stableAsyncCompleteIssue = useStableCallback(handleAsyncCompleteIssue);

  if (isLoading || isInitializing || isRoomLoading || areParticipantsLoading || !session || !userProfile) {
    if (!userProfile) {
      // Só pede para preencher a identidade quando a autenticação já assentou e
      // de fato não há perfil; enquanto carrega, não faz sentido pedir nada.
      if (isLoading || isInitializing) {
        return <LoadingScreen message="Carregando seu perfil..." />;
      }
      return <LoadingScreen message="Configurando identidade..." submessage="Preencha sua identidade para entrar na sala" />;
    }
    return <LoadingScreen message="Sincronizando cerimônia..." />;
  }

  if (!roomData) return <NotFound resourceName="sala de poker" />;
  if (!currentUser && joinError) {
    return (
      <div role="alert" className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="m-0 text-xl font-bold text-foreground">Não foi possível entrar na sala</h1>
        <p className="m-0 text-sm text-muted-foreground">{joinError}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <ModalButton onClick={() => router.push('/room')}>Ver as salas</ModalButton>
          <ModalButton variant="primary" onClick={() => setJoinError(null)}>Tentar de novo</ModalButton>
        </div>
      </div>
    );
  }
  if (!currentUser) return <LoadingScreen message="Juntando-se à squad..." submessage="Validando sua identidade global" />;

  const mappedTimer = roomData.timer ? {
    status: roomData.timer.status,
    initialDuration: roomData.timer.initialDuration || 120,
    remainingOnPause: roomData.timer.remainingOnPause ?? 120,
    endTime: roomData.timer.endTime ? Number(roomData.timer.endTime) : null
  } : undefined;

  if (roomData.mode === 'async') {
    return (
      <>
      <AsyncPokerRoom
        onDeleteRoom={onDeleteRoom}
        roomId={roomId}
        currentUser={currentUser}
        participants={participants || []}
        votes={votes || []}
        deck={roomData.deckType}
        revealedIssues={roomData.revealedIssues || []}
        onAsyncVote={stableAsyncVote}
        onAsyncReveal={stableAsyncReveal}
        onAsyncClear={stableAsyncClear}
        onSetDeck={stableSetDeck}
        onRemoveParticipant={stableRemoveParticipant}
        onUpdateParticipantRole={stableUpdateParticipantRole}
        isCurrentUserFacilitator={isCurrentUserFacilitator}
        roomTitle={roomData.title}
        roomTeam={roomData.team}
        issuesQueue={roomData.issuesQueue || []}
        onAddIssue={stableAddIssue}
        onBulkAddIssues={stableBulkAddIssues}
        onDeleteIssue={stableDeleteIssue}
        onCompleteIssue={stableAsyncCompleteIssue}
        onLeaveRoom={stableLeaveRoom}
        isSoundEnabled={isSoundEnabled}
        onSetIsSoundEnabled={stableSetIsSoundEnabled}
        onClaimFacilitator={stableClaimFacilitator}
        settings={roomData.settings}
        onUpdateSettings={stableUpdateSettings}
        creatorId={roomData.creatorId}
        onOpenFeedback={stableOpenFeedback}
        onOpenRetro={stableOpenRetro}
      />
      {deleteRoomDialog}
      <FeedbackWidget
        toolName="Scrum Poker"
        triggerVariant="none"
        externalTriggerSignal={feedbackSignal}
      />
      </>
    );
  }

  return (
    <>
      <PokerRoom
        onDeleteRoom={onDeleteRoom}
        roomId={roomId}
        currentUser={currentUser}
        participants={participants || []}
        socketOnline={socketOnline}
        votes={votes || []}
        deck={roomData.deckType}
        votesRevealed={roomData.votesRevealed}
        selectiveRevotingRole={roomData.selectiveRevotingRole || null}
        onVote={stableVote}
        onSetConfidence={stableSetConfidence}
        currentUserConfidence={currentUserConfidence}
        onSetDecisionNote={stableSetDecisionNote}
        onUpdateRefinementNotes={stableUpdateRefinementNotes}
        reactionsEnabled={reactionsEnabled}
        reactions={reactions}
        onReact={stableReact}
        onReveal={stableReveal}
        onClear={stableClear}
        onSelectiveRevote={stableSelectiveRevote}
        onSetDeck={stableSetDeck}
        onRemoveParticipant={stableRemoveParticipant}
        onUpdateParticipantRole={stableUpdateParticipantRole}
        currentUserVote={currentUserVote}
        isCurrentUserFacilitator={isCurrentUserFacilitator}
        runsAutomations={runsAutomations}
        currentTopic={roomData.currentTopic}
        onSetTopic={stableSetTopic}
        votingRounds={votingRounds || []}
        timer={mappedTimer}
        onSetTimerDuration={stableSetTimerDuration}
        onStartTimer={stableStartTimer}
        onPauseTimer={stablePauseTimer}
        onResumeTimer={stableResumeTimer}
        onResetTimer={stableResetTimer}
        serverTimeOffset={clockOffset}
        isSoundEnabled={isSoundEnabled}
        onSetIsSoundEnabled={stableSetIsSoundEnabled}
        roomTitle={roomData.title}
        roomTeam={roomData.team}
        issuesQueue={roomData.issuesQueue || []}
        activeIssueId={roomData.activeIssueId}
        referenceBaseline={roomData.referenceBaseline || null}
        onSetReference={stableSetReference}
        sessionStartedAt={roomData.sessionStartedAt}
        sessionEndedAt={roomData.sessionEndedAt}
        onAddIssue={stableAddIssue}
        onBulkAddIssues={stableBulkAddIssues}
        onSelectIssue={stableSelectIssue}
        onDeleteIssue={stableDeleteIssue}
        onCompleteIssue={stableCompleteIssue}
        onSkipIssue={stableSkipIssue}
        onParkIssue={stableParkIssue}
        onCancelIssue={stableCancelIssue}
        onStartSession={stableStartSession}
        onFinishSession={stableFinishSession}
        onUnskipIssue={stableUnskipIssue}
        onUncancelIssue={stableUncancelIssue}
        onRevoteIssue={stableRevoteIssue}
        settings={roomData.settings}
        onUpdateSettings={stableUpdateSettings}
        onClaimFacilitator={stableClaimFacilitator}
        onOpenFeedback={stableOpenFeedback}
        onOpenRetro={stableOpenRetro}
        messagesByChannel={messagesByChannel}
        onSendMessage={stableSendMessage}
        onDeleteMessage={stableDeleteMessage}
      />
      {deleteRoomDialog}
      <FeedbackWidget
        toolName="Scrum Poker"
        triggerVariant="none"
        externalTriggerSignal={feedbackSignal}
      />
    </>
  );
}
