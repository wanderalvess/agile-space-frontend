import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../../home/LinkedTeamWelcome', () => ({ LinkedTeamWelcome: () => null }));
vi.mock('../../../jira/JiraProfieldsImport', () => ({ JiraProfieldsImport: () => null }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ session: null }) }));
vi.mock('../../../../context/UserContext', () => ({ useUserContext: () => ({ userProfile: null }) }));
vi.mock('../../../../hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../../../hooks/useTeamAvatars', () => ({
  invalidateTeamAvatars: vi.fn(),
  useTeamAvatars: () => ({ avatarFor: () => undefined, members: [] }),
}));
vi.mock('../NextCeremonyCard', () => ({ NextCeremonyCard: () => null }));
vi.mock('../SprintBoard', () => ({ SprintBoard: () => null }));
vi.mock('../SprintCard', () => ({ SprintCard: () => null }));
vi.mock('../SummaryAside', () => ({ AttentionSection: () => null, ExploreSection: () => null, MovementsSection: () => null, TeamSection: () => null }));
vi.mock('../SummaryWelcome', () => ({ SummaryWelcome: () => null }));

import { SummaryTab } from '../SummaryTab';

function renderTab(over: { members?: unknown[]; canOpenPeople?: boolean } = {}) {
  const data = {
    squadId: 'MISSI', hasSquad: true, loading: false, error: null, rollup: over.members ? { squadId: 'MISSI' } : null, issues: [], members: over.members ?? [], myIssues: [],
    sprintName: '', refresh: vi.fn(async () => {}),
  } as never;
  return render(
    <SummaryTab
      data={data}
      userKey="a@b.c"
      sync={{ syncState: 'idle', syncError: null, runJiraSync: vi.fn(async () => {}) } as never}
      canManageTeam={false}
      canOpenPeople={over.canOpenPeople ?? false}
      canSyncNow
      onSyncNow={vi.fn()}
    />
  );
}

describe('Resumo: Importar do Jira', () => {
  it('o botão saiu do Resumo: a importação mora em Pessoas › Time', () => {
    renderTab();
    expect(screen.queryByRole('button', { name: /Importar do Jira/ })).toBeNull();
    // O Atualizar saiu: o Sincronizar do cabeçalho da squad é a única ação de atualizar.
    expect(screen.queryByRole('button', { name: /Atualizar/ })).toBeNull();
  });
});

describe('Resumo: aviso de capacidade', () => {
  const semHoras = [{ dbId: '1', squadId: 'MISSI', jiraAccountId: 'ana', displayName: 'Ana' }];
  const aviso = 'A capacidade da sprint fica mais precisa com as horas do time.';

  it('só aparece para a liderança: a quem não lidera o servidor não manda as horas, e o aviso seria falso', async () => {
    const { unmount } = renderTab({ members: semHoras });
    expect(screen.queryByText(aviso)).toBeNull();
    unmount();
    renderTab({ members: semHoras, canOpenPeople: true });
    expect(await screen.findByText(aviso)).toBeTruthy();
  });
});
