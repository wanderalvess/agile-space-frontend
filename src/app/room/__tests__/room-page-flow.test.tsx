import React, { Suspense } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from '@/lib/types';

const h = vi.hoisted(() => ({
  push: vi.fn(),
  toast: vi.fn(),
  api: {} as Record<string, ReturnType<typeof vi.fn>>,
  props: { current: null as null | Record<string, (...a: unknown[]) => unknown> },
  sockets: [] as { onmessage?: (e: { data: string }) => void; onopen?: () => void }[],
  session: { id: 'u1' },
  user: { userProfile: { name: 'Ana', email: '', cargo: 'Desenvolvedor(a)' }, requestIdentity: () => {}, isInitializing: false },
}));
const router = { push: h.push, replace: vi.fn() };
const toastApi = { toast: h.toast };

vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/room/R' }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: h.session, isLoading: false }) }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => h.user }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => toastApi }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'S' }) }));
vi.mock('@/hooks/useRoomPresence', () => { const p = { online: null, bindings: { presence: true, onPresence: () => {}, onPresenceMissing: () => {} } }; return { useRoomPresence: () => p }; });
vi.mock('@/components/feedback-widget', () => ({ FeedbackWidget: () => <div>feedback</div> }));
vi.mock('@/components/layout/LoadingScreen', () => ({ LoadingScreen: () => <div>carregando</div> }));
vi.mock('@/components/poker/PokerRoom', () => ({ PokerRoom: (p: never) => { h.props.current = p; return <div>sala</div>; } }));
vi.mock('@/components/poker/AsyncPokerRoom', () => ({ AsyncPokerRoom: (p: never) => { h.props.current = p; return <div>sala assíncrona</div>; } }));
vi.mock('../api', async (orig) => ({ ...(await orig<typeof import('../api')>()), pokerApi: h.api }));

import RoomPage from '../[id]/page';

const me = { id: 'u1', roomId: 'R', nickname: 'Ana', role: 'dev', globalRole: 'Desenvolvedor(a)', email: '', isFacilitator: true } as unknown as Participant;
const other = { id: 'u2', roomId: 'R', nickname: 'Bia', role: 'qa', globalRole: 'Analista de QA' } as unknown as Participant;
let people: Participant[];
let room: Record<string, unknown>;

beforeEach(() => {
  h.push.mockReset(); h.toast.mockReset(); h.props.current = null; h.sockets.length = 0;
  people = [me, other];
  room = {
    id: 'R', title: 'Refino', creatorId: 'u1', deckType: 'hours', version: 1, votesRevealed: true, activeIssueId: 'i1', sessionStartedAt: '2026-12-01T10:00:00Z',
    issuesQueue: [{ id: 'i1', title: 'Login', status: 'active' }, { id: 'i2', title: 'Outra', status: 'pending' }], settings: {}, createdAt: '2026-12-01T09:00:00Z',
  };
  for (const k of ['deleteRoom', 'joinRoom', 'leaveRoom', 'saveVote', 'removeVote', 'saveRound', 'clearVotes', 'sendHeartbeat', 'sendReaction', 'updateIssueNotes']) h.api[k] = vi.fn(async () => ({}));
  h.api.getRoom = vi.fn(async () => room);
  h.api.getParticipants = vi.fn(async () => people);
  h.api.getVotes = vi.fn(async () => []);
  h.api.getChatMessages = vi.fn(async () => []);
  h.api.getRounds = vi.fn(async () => [
    { id: 'old', issueId: 'i1', topic: 'Login', timestamp: '2026-12-01T10:05:00Z', votes: [], stats: {} },
    { id: 'new', issueId: 'i1', topic: 'Login', timestamp: '2026-12-01T10:20:00Z', votes: [], stats: {} },
  ]);
  h.api.saveOrUpdateRoom = vi.fn(async (r: object) => ({ ...r, version: 2 }));
  vi.stubGlobal('WebSocket', class { constructor() { h.sockets.push(this as never); } send() {} close() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function open(text = 'sala') {
  const params = Promise.resolve({ id: 'R' });
  await act(async () => { render(<Suspense fallback="..."><RoomPage params={params} /></Suspense>); });
  await waitFor(() => expect(screen.getByText(text)).toBeTruthy());
}

describe('página da sala', () => {
  it('pede todas as rodadas e entrega a mais recente primeiro', async () => {
    await open();
    expect(h.api.getRounds).toHaveBeenCalledWith('R', 0);
    expect((h.props.current!.votingRounds as unknown as { id: string }[]).map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('encerrar salvando leva a estimativa da mesa na mesma gravação', async () => {
    await open();
    await act(async () => { h.props.current!.onFinishSession({ points: '14', devPoints: '10', qaPoints: '4', rolePoints: { Developer: '10', QA: '4' } }); });
    expect(h.api.saveOrUpdateRoom).toHaveBeenCalledTimes(1);
    const saved = h.api.saveOrUpdateRoom.mock.calls[0][0];
    expect(saved.issuesQueue[0]).toMatchObject({ status: 'completed', estimatedPoints: '14', devPoints: '10', qaPoints: '4' });
    expect(saved.activeIssueId).toBeNull();
    expect(saved.issuesQueue[1].status).toBe('pending');
  });

  it('importar só resolve depois de gravar e rejeita se a gravação falhar', async () => {
    await open();
    h.api.saveOrUpdateRoom.mockRejectedValueOnce(new Error('HTTP 500'));
    await act(async () => { await expect(h.props.current!.onBulkAddIssues([{ title: 'Nova' }])).rejects.toThrow(); });
    await act(async () => { await expect(h.props.current!.onBulkAddIssues([{ title: 'Nova' }])).resolves.toBe(1); });
  });

  it('quem foi removido sai da sala e não entra de novo sozinho', async () => {
    await open();
    h.api.joinRoom.mockClear();
    people = [other];
    await act(async () => { h.sockets[0].onmessage?.({ data: JSON.stringify({ type: 'REFRESH_ROOM' }) }); });
    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/'));
    expect(h.api.joinRoom).not.toHaveBeenCalled();
  });

  it('entrada recusada mostra o motivo do servidor, sem ficar tentando sozinha', async () => {
    people = [other];
    h.api.joinRoom.mockRejectedValue(Object.assign(new Error('x'), { status: 403, detail: 'O facilitador tirou você desta sala.' }));
    await open('O facilitador tirou você desta sala.');
    expect(h.api.joinRoom).toHaveBeenCalledTimes(1);
    await act(async () => { screen.getByRole('button', { name: 'Tentar de novo' }).click(); });
    await waitFor(() => expect(h.api.joinRoom).toHaveBeenCalledTimes(2));
  });

  it('sair da sala assíncrona não apaga os votos; e o feedback abre nela', async () => {
    room.mode = 'async';
    await open('sala assíncrona');
    expect(screen.getByText('feedback')).toBeTruthy();
    await act(async () => { h.props.current!.onLeaveRoom(); });
    expect(h.api.leaveRoom).toHaveBeenCalledWith('R', 'u1');
    expect(h.api.removeVote).not.toHaveBeenCalled();
  });
});
