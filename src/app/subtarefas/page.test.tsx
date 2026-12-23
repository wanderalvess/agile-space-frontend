import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ squadId: 'A', pending: {} as Record<string, (v: unknown[]) => void> }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: h.squadId, squadName: h.squadId }) }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ isLeadership: true, isInitializing: false }) }));
vi.mock('@/components/page/PageShell', () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/page/PageHeader', () => ({ PageHeader: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/app/squad/subtask-templates-api', async (orig) => ({
  ...(await orig<typeof import('@/app/squad/subtask-templates-api')>()),
  subtaskTemplatesApi: {
    list: (id: string) => new Promise((r) => { h.pending[id] = r; }),
    jiraIssueTypes: async () => [],
    suggestedRoles: async () => [],
  },
}));

import SubtarefasPage from './page';

const tpl = (nome: string) => ({ id: nome, parentIssueType: null, jiraIssueTypeName: nome, role: 'NONE', titleTemplate: '{pai}', commentTemplate: null, active: true });

describe('Sub-tarefas: troca de squad', () => {
  it('a resposta atrasada da squad anterior não aparece na nova', async () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    const view = render(<SubtarefasPage />);
    h.squadId = 'B';
    view.rerender(<SubtarefasPage />);
    await act(async () => { h.pending.B([tpl('Da squad B')]); });
    expect(await screen.findByText('Da squad B')).toBeTruthy();
    await act(async () => { h.pending.A([tpl('Da squad A')]); });
    expect(screen.queryByText('Da squad A')).toBeNull();
    expect(screen.getByText('Da squad B')).toBeTruthy();
  });
});
