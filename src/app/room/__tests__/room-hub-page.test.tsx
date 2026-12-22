import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  profile: { current: null as null | { name: string; role: string } },
  push: vi.fn(),
  api: { listRooms: vi.fn(), getRoom: vi.fn(), deleteRoom: vi.fn() },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ session: { id: 'me' } }) }));
vi.mock('../../../context/UserContext', () => ({ useUserContext: () => ({ requestIdentity: vi.fn(), userProfile: h.profile.current }) }));
vi.mock('../../../hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'S1' }) }));
vi.mock('../../../hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../../components/page', async (orig) => ({
  ...(await orig<typeof import('../../../components/page')>()),
  PageShell: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('../../../components/rituals/RitualTabs', () => ({ RitualTabs: () => null }));
vi.mock('../../../components/poker/PokerGuide', () => ({ PokerGuide: () => null }));
vi.mock('../../../components/shared/ModuleIntegrationDialog', () => ({ ModuleIntegrationButton: () => null }));
vi.mock('../../../components/poker/CreateSessionModal', () => ({
  CreateSessionModal: ({ open }: { open: boolean }) => (open ? <div data-testid="criar" /> : null),
}));
vi.mock('../api', () => ({ pokerApi: h.api }));

import PokerHubPage from '../page';

const META = 'agileSpace_rooms_meta';

beforeEach(() => {
  h.profile.current = { name: 'Ana', role: 'Developer' };
  h.api.listRooms.mockResolvedValue([]);
  h.api.getRoom.mockReset();
  localStorage.clear();
  window.history.replaceState(null, '', '/room');
});
afterEach(cleanup);

describe('hub do Poker', () => {
  it('?nova=1 abre a criação quando o perfil está pronto e limpa a URL', async () => {
    window.history.replaceState(null, '', '/room?nova=1');
    await act(async () => { render(<PokerHubPage />); });
    await waitFor(() => expect(screen.getByTestId('criar')).toBeTruthy());
    expect(window.location.search).toBe('');
  });

  it('?nova=1 espera o perfil carregar em vez de se perder', async () => {
    h.profile.current = null;
    window.history.replaceState(null, '', '/room?nova=1');
    const { rerender } = render(<PokerHubPage />);
    await act(async () => {});
    expect(screen.queryByTestId('criar')).toBeNull();
    h.profile.current = { name: 'Ana', role: 'Developer' };
    await act(async () => { rerender(<PokerHubPage />); });
    await waitFor(() => expect(screen.getByTestId('criar')).toBeTruthy());
  });

  it('atalho local cuja sala deu 404 some da lista e do navegador; os demais ficam', async () => {
    localStorage.setItem(META, JSON.stringify([
      { roomId: 'GONE', type: 'poker', title: 'Sala apagada', team: 'X', createdAt: '2026-10-01T10:00:00Z' },
      { roomId: 'OK', type: 'poker', title: 'Sala viva', team: 'X', createdAt: '2026-10-02T10:00:00Z' },
    ]));
    h.api.getRoom.mockImplementation(async (id: string) => {
      if (id === 'GONE') throw Object.assign(new Error('x'), { status: 404 });
      return { id };
    });
    await act(async () => { render(<PokerHubPage />); });
    fireEvent.click(screen.getByRole('tab', { name: /Abertas neste navegador/ }));
    await waitFor(() => expect(screen.queryByText('Sala apagada')).toBeNull());
    expect(screen.getByText('Sala viva')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(META)!).map((r: any) => r.roomId)).toEqual(['OK']);
  });

  const ROOMS = [
    { id: 'R3', title: 'Refinamento 43', team: 'S1', deckType: 'hours', creatorId: 'me', participantIds: ['me'], createdAt: '2026-10-03T10:00:00Z', sessionStartedAt: '2026-10-03T10:00:00Z', issuesQueue: [{}, {}] },
    { id: 'R2', title: 'Pendências', team: 'S1', creatorId: 'bia', participantIds: ['bia'], createdAt: '2026-10-02T10:00:00Z' },
    { id: 'R1', title: 'Refinamento 42', team: 'S1', creatorId: 'bia', participantIds: ['me', 'bia'], createdAt: '2026-10-01T10:00:00Z', sessionStartedAt: '2026-10-01T10:00:00Z', sessionEndedAt: '2026-10-01T11:00:00Z' },
  ];
  const names = () => within(screen.getByRole('table')).getAllByRole('link').map((a) => a.textContent);

  it('faixa ao vivo, filtros com contagem, busca e a aba "Que participei"', async () => {
    h.api.listRooms.mockResolvedValue(ROOMS);
    await act(async () => { render(<PokerHubPage />); });
    const live = screen.getByRole('region', { name: 'Ao vivo agora' });
    fireEvent.click(within(live).getByRole('button', { name: 'Entrar na sala' }));
    expect(h.push).toHaveBeenLastCalledWith('/room/R3');
    expect(names()).toEqual(['Refinamento 43', 'Pendências', 'Refinamento 42']);
    fireEvent.click(screen.getByRole('button', { name: 'Encerradas 1' }));
    expect(names()).toEqual(['Refinamento 42']);
    fireEvent.click(screen.getByRole('tab', { name: 'Que participei' }));
    expect(names()).toEqual(['Refinamento 43', 'Refinamento 42']);
    fireEvent.change(screen.getByLabelText('Buscar sessão por nome'), { target: { value: '42' } });
    expect(names()).toEqual(['Refinamento 42']);
  });

  it('só quem criou exclui, com confirmação', async () => {
    h.api.listRooms.mockResolvedValue(ROOMS);
    h.api.deleteRoom.mockResolvedValue(undefined);
    await act(async () => { render(<PokerHubPage />); });
    expect(screen.getAllByRole('button', { name: /Excluir a sala/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir a sala Refinamento 43' }));
    expect(h.api.deleteRoom).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Excluir sala' })); });
    expect(h.api.deleteRoom).toHaveBeenCalledWith('R3');
    expect(names()).toEqual(['Pendências', 'Refinamento 42']);
  });

  it('falha não parece lista vazia, e as salas deste navegador seguem na aba', async () => {
    localStorage.setItem(META, JSON.stringify([{ roomId: 'LOC', type: 'poker', title: 'Sala local', team: 'X', createdAt: '2026-10-01T10:00:00Z' }]));
    h.api.listRooms.mockRejectedValue(new Error('queda'));
    await act(async () => { render(<PokerHubPage />); });
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar as sessões');
    fireEvent.click(screen.getByRole('tab', { name: /Abertas neste navegador/ }));
    expect(screen.getByText('Sala local')).toBeTruthy();
  });

  it('link de outro ritual colado aqui abre a sala de lá', async () => {
    await act(async () => { render(<PokerHubPage />); });
    fireEvent.change(screen.getByLabelText('Entrar com o código ou link'), { target: { value: 'https://x.com/retro/3f9a2c71-5d0e-4b86-a1c4-7e2d8b90f315' } });
    expect(screen.getByText('Retrospectiva')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(h.push).toHaveBeenLastCalledWith('/retro/3f9a2c71-5d0e-4b86-a1c4-7e2d8b90f315');
  });
});
