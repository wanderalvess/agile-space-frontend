import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Issue, Participant } from '@/lib/types';

const { toast, bar, report } = vi.hoisted(() => ({ toast: vi.fn(), bar: { current: {} as Record<string, unknown> }, report: { current: {} as Record<string, unknown> } }));
const toastApi = { toast };
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/room/R' }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => toastApi }));
vi.mock('@/app/room/jira-publish-api', async (orig) => ({ ...(await orig<object>()), jiraPublishApi: new Proxy({}, { get: () => async () => [] }) }));
vi.mock('../../../app/room/api', () => ({ pokerApi: {} }));
vi.mock('../PokerRoomBar', () => ({ PokerRoomBar: (p: Record<string, unknown>) => { bar.current = p; return <>{p.taskActions as React.ReactNode}</>; } }));
vi.mock('../TaskActionsBar', () => ({ TaskActionsBar: (p: { onFinish: () => void }) => <button onClick={p.onFinish}>encerrar</button> }));
vi.mock('../PokerSessionReport', () => ({ PokerSessionReport: (p: Record<string, unknown>) => { report.current = p; return <div>relatório</div>; } }));
vi.mock('../TemplateDialogs', () => ({ useSaveRoomTemplate: () => ({ openDialog: vi.fn() }) }));
vi.mock('../TopicQueue', () => ({ TopicQueue: () => null }));
vi.mock('../ParticipantList', () => ({ ParticipantList: () => null }));
vi.mock('../FacilitatorPanel', () => ({ FacilitatorPanel: () => null }));
vi.mock('../PokerGuide', () => ({ PokerGuide: () => null }));
vi.mock('../PokerChat', () => ({ PokerChat: () => null }));
vi.mock('../team-chat/TeamChat', () => ({ TeamChat: () => null }));
vi.mock('../IssueDetail', () => ({ IssueDetail: () => null }));
vi.mock('../ShareRoomDialog', () => ({ ShareRoomDialog: () => null }));
vi.mock('../JiraPublishDialog', () => ({ JiraPublishDialog: () => null }));
vi.mock('../JiraPublishQueue', () => ({ JiraPublishQueue: () => null }));
vi.mock('../JiraBatchPublishDialog', () => ({ JiraBatchPublishDialog: () => null }));
vi.mock('../TopicDisplay', () => ({ TopicDisplay: () => null }));
vi.mock('../RefinementNotes', () => ({ RefinementNotes: () => null, RefinementNotesPanel: () => null }));

import { PokerRoom } from '../PokerRoom';

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList);
  window.ResizeObserver = window.ResizeObserver || (class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver);
});
beforeEach(() => toast.mockClear());
afterEach(cleanup);

const now = new Date().toISOString();
const P = (id: string, role: string, globalRole: string) => ({ id, roomId: 'R', nickname: `Pessoa ${id}`, role, globalRole, lastSeen: now }) as unknown as Participant;
const d1 = P('d1', 'dev', 'Developer');
const d2 = P('d2', 'dev', 'Developer');
const q1 = P('q1', 'qa', 'QA');
const tl = P('tl', 'organizador', 'Tech Lead');
const vote = (participantId: string, value: string) => ({ id: participantId, participantId, roomId: 'R', value });

function room(over: Record<string, unknown>) {
  const fns = Object.fromEntries(['onVote', 'onReveal', 'onClear', 'onSetDeck', 'onRemoveParticipant', 'onUpdateParticipantRole', 'onSetTopic', 'onSetTimerDuration', 'onStartTimer', 'onPauseTimer',
    'onResumeTimer', 'onResetTimer', 'onSetIsSoundEnabled', 'onOpenFeedback', 'onAddIssue', 'onBulkAddIssues', 'onSelectIssue', 'onDeleteIssue', 'onCompleteIssue', 'onSkipIssue', 'onFinishSession',
    'onStartSession', 'onUpdateSettings', 'onClaimFacilitator'].map((k) => [k, vi.fn()]));
  const props = {
    roomId: 'R', currentUser: d1, participants: [d1, d2, q1], votes: [], deck: 'hours', votesRevealed: true, currentUserVote: null, isCurrentUserFacilitator: true,
    votingRounds: [], isSoundEnabled: false, issuesQueue: [{ id: 'i1', title: 'Login', status: 'active' }, { id: 'i2', title: 'Outra', status: 'pending' }] as Issue[], activeIssueId: 'i1', sessionStartedAt: now,
    socketOnline: new Set(['d1', 'd2', 'q1', 'tl']), settings: {}, ...fns, ...over,
  };
  const view = render(<PokerRoom {...(props as unknown as React.ComponentProps<typeof PokerRoom>)} />);
  return { ...view, fns };
}

describe('PokerRoom: regras da mesa', () => {
  it('auto-consenso não salva quando todos votaram "?"', () => {
    const { fns } = room({ settings: { autoConsensus: true }, votes: [vote('d1', '?'), vote('d2', '?')] });
    expect(fns.onCompleteIssue).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it('auto-consenso salva quando o valor é o mesmo', () => {
    const { fns } = room({ settings: { autoConsensus: true }, votes: [vote('d1', '8'), vote('d2', '8')] });
    expect(fns.onCompleteIssue).toHaveBeenCalledTimes(1);
    expect(fns.onCompleteIssue.mock.calls[0][0]).toBe('8');
  });

  it('o contador não troca o voto de quem está fora de "Quem vota" pelo de quem falta', () => {
    room({ votesRevealed: false, participants: [d1, d2, q1, tl], votes: [vote('d1', '8'), vote('tl', '4')] });
    expect([bar.current.votedCount, bar.current.voterTotal]).toEqual([1, 3]);
  });

  it('"sua vez" só avisa depois de iniciar o refinamento', () => {
    const over = { votesRevealed: false, settings: { turnNotification: true } };
    room({ ...over, sessionStartedAt: undefined });
    expect(toast).not.toHaveBeenCalled();
    cleanup();
    room(over);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'É a sua vez de votar!' }));
  });

  it('com revelação anônima o total aparece', () => {
    const { container } = room({ settings: { anonymousReveal: true }, votes: [vote('d1', '10'), vote('d2', '10'), vote('q1', '4')] });
    expect(container.textContent).toContain('Revelação anônima');
    expect(container.textContent).toMatch(/14\s*h/);
  });

  it('encerrar com a mesa revelada oferece salvar, e leva a estimativa', () => {
    const { fns } = room({ votes: [vote('d1', '10'), vote('q1', '4')] });
    fireEvent.click(screen.getAllByText('encerrar')[0]);
    expect(screen.getByRole('alert').textContent).toContain('(DEV 10h / QA 4h)');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e encerrar' }));
    expect(fns.onFinishSession).toHaveBeenCalledWith(expect.objectContaining({ points: '14', devPoints: '10', qaPoints: '4' }));
  });

  it('Esc já usado por um menu não tira da apresentação', () => {
    room({ votesRevealed: false });
    React.act(() => (bar.current.onTheater as () => void)());
    const on = () => screen.queryByRole("button", { name: /apresentação/i }) !== null;
    expect(on()).toBe(true);
    const used = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
    used.preventDefault();
    React.act(() => { window.dispatchEvent(used); });
    expect(on()).toBe(true);
    React.act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(on()).toBe(false);
  });

  it('"Atualizar histórico" só para quem facilita', () => {
    const done = { activeIssueId: null, sessionEndedAt: now, issuesQueue: [{ id: 'i1', title: 'Login', status: 'completed', estimatedPoints: '8' }] };
    room({ ...done, isCurrentUserFacilitator: false });
    expect(screen.getByText('relatório')).toBeTruthy();
    expect(report.current.onRefreshHistory).toBeUndefined();
    cleanup();
    room(done);
    expect(typeof report.current.onRefreshHistory).toBe('function');
  });
});
