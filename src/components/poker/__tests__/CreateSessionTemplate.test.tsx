import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { saveOrUpdateRoom, store } = vi.hoisted(() => ({
  saveOrUpdateRoom: vi.fn(),
  store: { current: {} as Record<string, unknown> },
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/poker', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: { id: 'u1' } }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'squad-1' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/components/shared/SquadChoiceField', () => ({ SquadChoiceField: () => <div>squad</div> }));
vi.mock('@/app/room/api', () => ({ pokerApi: { saveOrUpdateRoom: (...a: unknown[]) => saveOrUpdateRoom(...a) } }));
vi.mock('../TemplateDialogs', () => ({ TemplateManagerDialog: () => null, useSquadPokerTemplates: () => store.current }));
vi.mock('@/components/room-kit', async (orig) => ({
  ...(await orig<typeof import('@/components/room-kit')>()),
  SelectField: ({ value, onChange, options, ...rest }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; 'aria-label'?: string }) => (
    <select aria-label={rest['aria-label']} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));

import { CreateSessionModal } from '../CreateSessionModal';

const template = {
  id: 't1', name: 'Refino', deckType: 'tshirt', createdAt: '',
  settings: { tshirtEquivalents: { P: { value: 4, unit: 'hora' } }, votingCargos: ['Developer', 'Tech Lead'] },
  backlog: [{ title: 'Login', jiraLink: 'https://j.example/browse/DDW-12', type: 'dev' }],
};

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList);
  window.ResizeObserver = window.ResizeObserver || (class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver);
});
beforeEach(() => { saveOrUpdateRoom.mockReset(); saveOrUpdateRoom.mockResolvedValue({ id: 'sala-1' }); store.current = { templates: [template], status: 'ready', refresh: vi.fn() }; });
afterEach(cleanup);

const select = () => screen.getByRole('combobox', { name: 'Template' }) as HTMLSelectElement;
const create = async () => {
  fireEvent.change(screen.getByLabelText('Nome da sala'), { target: { value: 'Refino' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar sala' }));
  await waitFor(() => expect(saveOrUpdateRoom).toHaveBeenCalledTimes(1));
  return saveOrUpdateRoom.mock.calls[0][0];
};

describe('CreateSessionModal: templates', () => {
  it('leva a chave do Jira e mostra a equivalência do template', async () => {
    render(<CreateSessionModal open onOpenChange={vi.fn()} />);
    fireEvent.change(select(), { target: { value: 't1' } });
    expect((screen.getByLabelText('Quantidade para P') as HTMLInputElement).value).toBe('4');
    const room = await create();
    expect(room.issuesQueue[0].key).toBe('DDW-12');
    expect(room.settings.tshirtEquivalents).toEqual({ P: { value: 4, unit: 'hora' } });
  });

  it('voltar para "Sessão em branco" volta ao padrão', async () => {
    render(<CreateSessionModal open onOpenChange={vi.fn()} />);
    const blank = select().value;
    fireEvent.change(select(), { target: { value: 't1' } });
    fireEvent.change(select(), { target: { value: blank } });
    const room = await create();
    expect(room.deckType).toBe('hours');
    expect(room.issuesQueue ?? []).toEqual([]);
    expect(room.settings.votingCargos).not.toContain('Tech Lead');
    expect(room.settings.tshirtEquivalents).toBeUndefined();
  });

  it('falha ao carregar aparece, com "Tentar de novo"', () => {
    const refresh = vi.fn();
    store.current = { templates: [], status: 'error', refresh };
    render(<CreateSessionModal open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
