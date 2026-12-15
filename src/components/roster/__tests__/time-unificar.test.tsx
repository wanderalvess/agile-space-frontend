import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SquadMember } from '@/lib/types';
import { findDuplicates, sameTeamPerson } from '@/lib/roster/duplicates';
import { RosterTable } from '../RosterTable';
import { UnifyDialog } from '../UnifyDialog';
import { baseRoleOf } from '../hooks/useMemberEdits';

const m = (over: Partial<SquadMember>): SquadMember => ({ dbId: 'd', squadId: 'S', jiraAccountId: 'x', displayName: 'X', ...over });

describe('Duplicadas no time: só conta do Jira ou e-mail, nunca o nome', () => {
  it('casa conta sem caixa/espaços e e-mail; homônimos não casam', () => {
    expect(sameTeamPerson(m({ jiraAccountId: 'Ana.Silva' }), m({ jiraAccountId: ' ana.silva ' }))).toBe(true);
    expect(sameTeamPerson(m({ jiraAccountId: 'a', email: 'A@x.com' }), m({ jiraAccountId: 'b', email: 'a@x.com ' }))).toBe(true);
    expect(sameTeamPerson(m({ jiraAccountId: 'a', displayName: 'Ana Silva' }), m({ jiraAccountId: 'b', displayName: 'Ana Silva' }))).toBe(false);
  });

  it('findDuplicates devolve a outra linha dos dois lados', () => {
    const a = m({ jiraAccountId: 'a', email: 'p@x.com' });
    const b = m({ jiraAccountId: 'b', email: 'p@x.com' });
    const c = m({ jiraAccountId: 'c' });
    const d = findDuplicates([a, b, c]);
    expect(d.a).toBe(b);
    expect(d.b).toBe(a);
    expect(d.c).toBeUndefined();
  });
});

const edits = {
  draftOf: (x: SquadMember) => ({ capacityText: '6', capacity: 6, valid: true, role: baseRoleOf(x), dirty: false }),
  setRole: vi.fn(), saveRole: vi.fn(), savingId: null,
} as unknown as Parameters<typeof RosterTable>[0]['edits'];

describe('Time: tabela', () => {
  const a = m({ jiraAccountId: 'a', displayName: 'Ana', email: 'ana@x.com', role: 'QA', inTeam: true, capacityHoursPerDay: 5 });
  const b = m({ jiraAccountId: 'b', displayName: 'Ana S.', email: 'ana@x.com', role: 'Developer', inTeam: true });

  it('liderança: aviso "Duplicada no time", Unificar e nenhuma coluna de horas', () => {
    const onUnify = vi.fn();
    render(<RosterTable members={[a, b]} isAdmin={false} canManageTeam isLeadership edits={edits} duplicates={{ a: b, b: a }} onUnify={onUnify} onRemove={vi.fn()} />);
    expect(screen.getAllByText('Duplicada no time')).toHaveLength(2);
    expect(screen.queryByText(/Sugeridas|Reais|Semanal|Sprint \(10/)).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /Unificar/ })[0]);
    expect(onUnify).toHaveBeenCalledWith(a, b);
  });

  it('quem não lidera: só nome e papel, sem e-mail nem ações', () => {
    render(<RosterTable members={[a]} isAdmin={false} canManageTeam={false} isLeadership={false} edits={edits} duplicates={{}} onUnify={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('QA')).toBeTruthy();
    expect(screen.queryByText('ana@x.com')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('UnifyDialog', () => {
  it('envia a linha que fica e de qual lado vem cada campo', () => {
    const a = m({ jiraAccountId: 'a', displayName: 'Ana', email: 'ana@x.com', role: 'QA' });
    const b = m({ jiraAccountId: 'b', displayName: 'Ana S.', email: 'ana@x.com', role: 'Developer', claimedByUid: 'u' });
    const onConfirm = vi.fn();
    render(<UnifyDialog open onOpenChange={vi.fn()} a={a} b={b} saving={false} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByLabelText('Linha que fica: Ana S. · b'));
    fireEvent.click(screen.getByLabelText('Papel: Developer'));
    fireEvent.click(screen.getByRole('button', { name: /^Unificar$/ }));
    expect(onConfirm).toHaveBeenCalledWith({
      keepId: 'b', dropId: 'a',
      // a linha que fica é b: o papel de b é "keep"; o resto segue o lado a (que agora é "drop").
      choices: { role: 'keep', hours: 'drop', access: 'drop', email: 'drop' },
    });
  });
});
