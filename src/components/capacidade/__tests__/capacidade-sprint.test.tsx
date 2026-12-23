import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SquadIssueSnapshot, SquadMember } from '@/lib/types';

vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ isLeadership: true, isInitializing: false, userProfile: { role: 'user' } }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'S', squadName: 'Squad' }) }));
vi.mock('@/components/capacidade/CapacidadeAusencias', () => ({ CapacidadeAusencias: () => null }));

vi.mock('@/store/useSquadStore', () => {
  const h = 3600;
  const issue = (o: Partial<SquadIssueSnapshot>) => ({ jiraKey: 'K', assigneeId: 'ana', sprintId: '42', estimateSec: 0, ...o }) as SquadIssueSnapshot;
  const store = {
    // 40 h desta sprint (a história soma as subtarefas: só 0 h são dela) e 100 h de uma sprint já encerrada.
    issuesSnapshot: [
      issue({ jiraKey: 'HIST', estimateSec: 40 * h, ownOriginalEstimateSec: 0 }),
      issue({ jiraKey: 'SUB', estimateSec: 40 * h, ownOriginalEstimateSec: 40 * h, parentKey: 'HIST' }),
      issue({ jiraKey: 'VELHA', sprintId: '41', estimateSec: 100 * h }),
    ],
    rollup: { sprintId: '42', diasUteisTotal: 8, diasUteisRestantes: 3 },
    fetchSquadDetail: vi.fn(),
    batchUpdateMembers: vi.fn(),
  };
  return { useSquadStore: (sel: (s: typeof store) => unknown) => sel(store) };
});
const members = [{ dbId: 'd', squadId: 'S', jiraAccountId: 'ana', displayName: 'Ana', inTeam: true, role: 'Developer', capacityHoursPerDay: 6, systemCalculatedCapacityHoursPerDay: 6 } as SquadMember];
vi.mock('@/components/roster/hooks/useRosterData', () => ({
  useRosterData: () => ({ config: null, members, phase: 'ready', reload: vi.fn(), refreshMembers: vi.fn() }),
  useCanManageTeam: () => ({ canManageTeam: true, permissionLoaded: true }),
}));

import { CapacidadeScreen } from '../CapacidadeScreen';

describe('Pessoas › Capacidade: horas da sprint', () => {
  it('compara só a sprint atual, sem contar história e subtarefa em dobro, com os dias úteis de verdade', () => {
    render(<CapacidadeScreen />);
    // 8 dias úteis (há feriado) x 6 h = 48 h, e não 60.
    expect(screen.getByText('40 / 48 h')).toBeTruthy();
    expect(screen.getByText('40 / 48 h').className).not.toContain('text-destructive');
  });
});
