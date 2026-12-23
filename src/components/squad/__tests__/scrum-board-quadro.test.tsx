import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ boards: vi.fn(), work: vi.fn(), save: vi.fn() }));

vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ isLeadership: true }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useJiraSettings', () => ({ useJiraSettings: () => ({ settings: { domain: 'jira.x', token: 't' } }), getJiraCredentials: vi.fn() }));
vi.mock('@/app/squad/api', () => ({ squadApi: { saveSquad: m.save } }));
vi.mock('@/lib/squad-board-config', () => ({ applyBoardConfig: (d: unknown) => d, effectiveBoardConfig: () => ({}), boardConfigApi: { get: async () => null } }));
vi.mock('@/services/greenhopperService', async (orig) => ({ ...(await orig<typeof import('@/services/greenhopperService')>()), fetchScrumBoards: m.boards, fetchGreenhopperWorkData: m.work }));

import { EMPTY_GREENHOPPER_DATA as EMPTY } from '@/services/greenhopperService';
import { SquadScrumBoard } from '../SquadScrumBoard';

const abertos = () => m.work.mock.calls.map(([a]) => a.rapidViewId);
beforeEach(() => {
  m.boards.mockReset().mockResolvedValue([{ id: 999, name: 'Primeiro do projeto' }]);
  m.work.mockReset().mockResolvedValue(EMPTY);
  m.save.mockReset().mockResolvedValue({});
});

describe('Quadro: qual quadro do Jira abre', () => {
  it('abre o quadro que a squad escolheu, sem procurar outro nem gravar nada', async () => {
    render(<SquadScrumBoard squadId="A" jiraProjectKey="A" rapidViewId="77" rememberBoard />);
    await waitFor(() => expect(abertos()).toContain('77'));
    expect(m.boards).not.toHaveBeenCalled();
    expect(m.save).not.toHaveBeenCalled();
  });

  it('a escolha que chega depois (ou a de outra squad) vale no lugar da anterior', async () => {
    const { rerender } = render(<SquadScrumBoard squadId="A" jiraProjectKey="A" rapidViewId="77" rememberBoard />);
    await waitFor(() => expect(abertos()).toContain('77'));
    rerender(<SquadScrumBoard squadId="B" jiraProjectKey="B" rapidViewId="88" rememberBoard />);
    await waitFor(() => expect(abertos().at(-1)).toBe('88'));
  });

  it('squad sem quadro escolhido: usa o primeiro do projeto e guarda', async () => {
    render(<SquadScrumBoard squadId="A" jiraProjectKey="A" rapidViewId="" rememberBoard />);
    await waitFor(() => expect(m.save).toHaveBeenCalledWith('A', { rapidViewId: '999' }));
  });

  it('sem ter lido a configuração da squad, abre um quadro mas não grava por cima do escolhido', async () => {
    render(<SquadScrumBoard squadId="A" jiraProjectKey="A" rapidViewId="" />);
    await waitFor(() => expect(abertos()).toContain(999));
    expect(m.save).not.toHaveBeenCalled();
  });
});
