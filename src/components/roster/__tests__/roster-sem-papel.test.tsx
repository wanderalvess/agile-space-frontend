import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { SquadMember } from '@/lib/types';
import { RosterTable } from '../RosterTable';
import { baseRoleOf } from '../hooks/useMemberEdits';

const rule = { baseHours: 6 } as unknown as Parameters<typeof RosterTable>[0]['rule'];

const member = (over: Partial<SquadMember>): SquadMember => ({
  dbId: `S_${over.jiraAccountId}`,
  squadId: 'S',
  jiraAccountId: 'x',
  displayName: 'X',
  capacityHoursPerDay: 6,
  ...over,
});

const edits = {
  draftOf: (m: SquadMember) => ({ capacityText: '6', capacity: 6, valid: true, role: baseRoleOf(m), dirty: false }),
  setCapacityText: vi.fn(),
  setRole: vi.fn(),
  saveRow: vi.fn(),
  restoreRow: vi.fn(),
  savingId: null,
} as unknown as Parameters<typeof RosterTable>[0]['edits'];

const person = {
  openId: null, loadingId: null, savingId: null, resolved: {}, drafts: {}, toggle: vi.fn(), patch: vi.fn(), save: vi.fn(),
} as unknown as Parameters<typeof RosterTable>[0]['person'];

function renderTable(members: SquadMember[], canManageTeam: boolean) {
  return render(
    <RosterTable members={members} rule={rule} isAdmin={false} canManageTeam={canManageTeam} edits={edits} person={person} onRemove={vi.fn()} />
  );
}

describe('Equipe: quem veio só do Jira, sem papel no time', () => {
  const ana = member({ jiraAccountId: 'ana', displayName: 'Ana', role: 'QA', inTeam: true });
  const beto = member({ jiraAccountId: 'beto', displayName: 'Beto', role: 'Developer', inTeam: false });

  it('papel base: vazio para quem está fora do time, o do cadastro para quem está dentro', () => {
    expect(baseRoleOf(ana)).toBe('QA');
    expect(baseRoleOf(beto)).toBe('');
    expect(baseRoleOf(member({ jiraAccountId: 'c' }))).toBe('Developer');
  });

  it('separa o grupo e, para quem gere o time, explica como incluir', () => {
    renderTable([beto, ana], true);
    expect(screen.getByText('No Jira, sem papel no time (1)')).toBeTruthy();
    expect(screen.getByText(/Escolha o papel e salve para incluir no time/)).toBeTruthy();
    const rows = screen.getAllByRole('rowgroup').map((g) => within(g).getAllByText(/^(Ana|Beto)$/)[0].textContent);
    expect(rows).toEqual(['Ana', 'Beto']);
  });

  it('sem permissão, mostra "Sem papel no time" no lugar do papel', () => {
    renderTable([ana, beto], false);
    expect(screen.getByText('Sem papel no time')).toBeTruthy();
    expect(screen.queryByText(/Escolha o papel/)).toBeNull();
  });

  it('sem ninguém fora do time, não há grupo', () => {
    renderTable([ana], true);
    expect(screen.queryByText(/sem papel no time/)).toBeNull();
  });
});
