import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ toast: vi.fn(), onImported: null as null | ((r: unknown) => void) }));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock('@/components/jira/JiraProfieldsImport', () => ({
  JiraProfieldsImport: (p: { onImported: (r: unknown) => void }) => {
    h.onImported = p.onImported;
    return <div data-testid="importador-profields" />;
  },
}));

import { GovernanceHub } from '../GovernanceHub';

describe('GovernanceHub: a aba Jira do Admin usa o mesmo importador do onboarding', () => {
  it('renderiza o importador por Profields, não um painel próprio', () => {
    render(<GovernanceHub />);
    expect(screen.getByTestId('importador-profields')).toBeTruthy();
    expect(screen.getByText('Importar squads do Jira')).toBeTruthy();
  });

  it('avisa quais squads foram importadas e quais ficaram de fora', () => {
    render(<GovernanceHub />);
    h.onImported?.({ importedProjects: [{ id: 'DDWMISSI' }], notImportedKeys: ['DDWX'] });
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'DDWMISSI importada', description: 'Sem importar: DDWX.' }));
  });
});
