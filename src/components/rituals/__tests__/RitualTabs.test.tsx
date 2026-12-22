import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ push: vi.fn(), live: vi.fn(), squad: { squadId: 'S1', squadName: 'Um' } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => h.squad }));
vi.mock('@/hooks/home/sources', () => ({ fetchLiveSessions: h.live }));

import { RitualTabs } from '../RitualTabs';

afterEach(() => { cleanup(); h.live.mockReset(); h.squad = { squadId: 'S1', squadName: 'Um' }; });

describe('abas dos rituais', () => {
  it('os seis nos endereços de sempre, o atual marcado e o ponto só em quem está ao vivo', async () => {
    h.live.mockResolvedValue([{ tool: 'retro', status: 'live' }, { tool: 'poker', status: 'planning' }]);
    await act(async () => { render(<RitualTabs current="poker" />); });
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/room', '/retro', '/showcase', '/brainstorming', '/health-check', '/action-plan']);
    expect(screen.getByRole('link', { name: 'Scrum Poker' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /Retrospectiva.*ao vivo agora/ })).toBeTruthy();
  });

  it('falha ou sem squad: as abas seguem, sem ponto', async () => {
    h.live.mockRejectedValue(new Error('queda'));
    await act(async () => { render(<RitualTabs current="retro" />); });
    expect(screen.getAllByRole('link')).toHaveLength(6);
    expect(screen.queryByText(/ao vivo/)).toBeNull();
    cleanup();
    h.live.mockReset();
    h.squad = { squadId: '', squadName: '' };
    await act(async () => { render(<RitualTabs current="retro" />); });
    expect(h.live).not.toHaveBeenCalled();
  });

  it('no celular troca pelo seletor', async () => {
    h.live.mockResolvedValue([]);
    await act(async () => { render(<RitualTabs current="poker" />); });
    fireEvent.change(screen.getByLabelText('Trocar de ritual'), { target: { value: 'health' } });
    expect(h.push).toHaveBeenCalledWith('/health-check');
  });
});
