import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
const switchProject = vi.fn();
let active = 'BETA';
let settled = true;
const memberships = {
  activeProjectId: 'BETA',
  memberships: [
    { projectId: 'ALFA', projectName: 'Squad ALFA', leadership: true },
    { projectId: 'BETA', projectName: 'Squad BETA', leadership: false },
  ],
};

vi.mock('next/navigation', () => ({
  usePathname: () => '/squad/configuracoes/avisos',
  useRouter: () => ({ replace, push: vi.fn() }),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ switchProject }) }));
vi.mock('@/hooks/useMyMemberships', () => ({ useMyMemberships: () => ({ memberships, settled }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: active }) }));

import { readSquadParam, useSquadFromLink, withoutSquadParam } from '../useSquadFromLink';
import { SquadLinkNotice } from '../SquadLinkNotice';

function at(search: string) {
  window.history.replaceState(null, '', `/squad/configuracoes/avisos${search}`);
}

beforeEach(() => {
  replace.mockReset();
  switchProject.mockReset().mockResolvedValue(undefined);
  active = 'BETA';
  settled = true;
});
afterEach(() => {
  cleanup();
  at('');
});

describe('squad do link: as telas da Squad abrem na squad do ?squadId=', () => {
  it('lê e tira o parâmetro sem perder o resto', () => {
    expect(readSquadParam('?squadId=ALFA&x=1')).toBe('ALFA');
    expect(readSquadParam('?x=1')).toBe('');
    expect(withoutSquadParam('/squad/metricas', '?pergunta=discrepancias&squadId=ALFA', '#a')).toBe('/squad/metricas?pergunta=discrepancias#a');
    expect(withoutSquadParam('/squad', '?squadId=ALFA')).toBe('/squad');
  });

  it('o caso do bug: lidera ALFA, está na BETA, segue link da ALFA -> troca para ALFA e avisa', async () => {
    at('?squadId=ALFA');
    const { result } = renderHook(() => useSquadFromLink());
    await waitFor(() => expect(result.current.state.status).toBe('switched'));
    expect(switchProject).toHaveBeenCalledWith('ALFA');
    expect(result.current.state).toMatchObject({ squadId: 'ALFA', squadName: 'Squad ALFA' });
    expect(replace).toHaveBeenCalledWith('/squad/configuracoes/avisos', { scroll: false });
  });

  it('squad que não é da pessoa: não troca e diz isso', async () => {
    at('?squadId=GAMA');
    const { result } = renderHook(() => useSquadFromLink());
    await waitFor(() => expect(result.current.state.status).toBe('not-member'));
    expect(switchProject).not.toHaveBeenCalled();
    render(<SquadLinkNotice state={result.current.state} onDismiss={() => {}} />);
    expect(screen.getByRole('alert').textContent).toContain('Você não faz parte da squad GAMA');
  });

  it('já é a squad ativa: só limpa o endereço', async () => {
    at('?squadId=beta');
    renderHook(() => useSquadFromLink());
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(switchProject).not.toHaveBeenCalled();
  });

  it('sem parâmetro: nada acontece', () => {
    const { result } = renderHook(() => useSquadFromLink());
    expect(result.current.state.status).toBe('idle');
    expect(switchProject).not.toHaveBeenCalled();
  });

  it('espera os vínculos chegarem antes de decidir', () => {
    settled = false;
    at('?squadId=ALFA');
    const { result } = renderHook(() => useSquadFromLink());
    expect(result.current.state.status).toBe('idle');
    expect(switchProject).not.toHaveBeenCalled();
  });

  it('falha na troca: avisa sem mostrar outra squad', async () => {
    switchProject.mockRejectedValue(new Error('x'));
    at('?squadId=ALFA');
    const { result } = renderHook(() => useSquadFromLink());
    await waitFor(() => expect(result.current.state.status).toBe('failed'));
  });

  it('o aviso de troca pode ser fechado', async () => {
    at('?squadId=ALFA');
    const { result } = renderHook(() => useSquadFromLink());
    await waitFor(() => expect(result.current.state.status).toBe('switched'));
    act(() => result.current.dismiss());
    expect(result.current.state.status).toBe('idle');
  });
});
