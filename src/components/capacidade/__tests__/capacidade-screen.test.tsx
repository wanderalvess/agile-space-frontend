import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SquadMember } from '@/lib/types';

const state = vi.hoisted(() => ({ isLeadership: true, rosterArgs: [] as string[] }));

vi.mock('next/link', () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ isLeadership: state.isLeadership, isInitializing: false, userProfile: { role: 'user' } }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'S', squadName: 'Squad' }) }));
vi.mock('@/components/capacidade/CapacidadeAusencias', () => ({ CapacidadeAusencias: () => <div>ausencias</div> }));
vi.mock('@/store/useSquadStore', () => {
  const fetchSquadDetail = vi.fn();
  const store = { issuesSnapshot: [], rollup: null, fetchSquadDetail, batchUpdateMembers: vi.fn() };
  return { useSquadStore: (sel: (s: typeof store) => unknown) => sel(store) };
});

const mk = (over: Partial<SquadMember>): SquadMember => ({ dbId: 'd', squadId: 'S', jiraAccountId: 'x', displayName: 'X', inTeam: true, ...over });
const members = [
  mk({ jiraAccountId: 'dev', displayName: 'Dora Dev', role: 'Developer', capacityHoursPerDay: 6, systemCalculatedCapacityHoursPerDay: 6 }),
  mk({ jiraAccountId: 'pl', displayName: 'Paula PL', role: 'People Lead', capacityHoursPerDay: 4, systemCalculatedCapacityHoursPerDay: 6 }),
  mk({ jiraAccountId: 'am', displayName: 'Ari AM', role: 'Agile Master', capacityHoursPerDay: 3, systemCalculatedCapacityHoursPerDay: 6 }),
  mk({ jiraAccountId: 'sem', displayName: 'Sem Papel', role: '', inTeam: false, capacityHoursPerDay: 6, systemCalculatedCapacityHoursPerDay: 6 }),
];

vi.mock('@/components/roster/hooks/useRosterData', () => ({
  useRosterData: (squadId: string) => {
    state.rosterArgs.push(squadId);
    return { config: null, members: squadId ? members : [], phase: 'ready', reload: vi.fn(), refreshMembers: vi.fn() };
  },
  useCanManageTeam: () => ({ canManageTeam: true, permissionLoaded: true }),
}));

import { CapacidadeScreen } from '../CapacidadeScreen';

describe('Pessoas › Capacidade', () => {
  beforeEach(() => {
    state.isLeadership = true;
    state.rosterArgs = [];
  });

  it('liderança: horas sugeridas e reais por pessoa, inclusive PL e Agile Master e quem está sem papel', () => {
    render(<CapacidadeScreen />);
    expect(screen.getByRole('columnheader', { name: /Sugeridas/ })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /Reais/ })).toBeTruthy();
    expect(screen.getByText('Paula PL')).toBeTruthy();
    expect(screen.getByText('Ari AM')).toBeTruthy();
    expect(screen.getByText('Sem papel definido')).toBeTruthy();
    expect(screen.getByLabelText('Horas reais por dia de Paula PL')).toHaveProperty('value', '4');
    expect(screen.getByText('ausencias')).toBeTruthy();
  });

  it('tem Baixar modelo, Importar planilha e Exportar', () => {
    render(<CapacidadeScreen />);
    for (const name of [/Baixar modelo/, /Importar planilha/, /Exportar/, /Regra de cálculo/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('o filtro por papel não esconde papéis que não lançam horas', () => {
    render(<CapacidadeScreen />);
    fireEvent.change(screen.getByLabelText('Buscar integrante'), { target: { value: 'Paula' } });
    expect(screen.getByText('Paula PL')).toBeTruthy();
    expect(screen.queryByText('Dora Dev')).toBeNull();
  });

  it('quem não lidera não recebe horas: aviso no lugar e nenhuma leitura do time', () => {
    state.isLeadership = false;
    render(<CapacidadeScreen />);
    expect(screen.getByText('A capacidade da squad é da liderança.')).toBeTruthy();
    expect(screen.queryByText('Paula PL')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    // o time não é pedido ao servidor (squadId vazio)
    expect(state.rosterArgs.every((id) => id === '')).toBe(true);
  });
});
