import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('@/hooks/useJiraSettings', () => ({ useJiraSettings: () => ({ settings: { domain: 'jira.exemplo.com', token: 'tok' }, loading: false }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: null }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useSavedJqls', () => ({ useSavedJqls: () => ({ savedJqls: [], saveJql: vi.fn(), deleteJql: vi.fn() }) }));
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => vi.fn() }));
vi.mock('@/services/jiraService', () => ({
  fetchJiraIssues: h.fetch,
  enrichWithCodificacaoChildren: async (_d: string, _t: string, i: unknown) => i,
  enrichWithParentContext: async (_d: string, _t: string, i: unknown) => i,
  parseJiraXml: vi.fn(),
}));

import { JiraImportModal } from '../JiraImportModal';

const issue = (key: string, over: Record<string, unknown> = {}) => ({
  key, title: `Título ${key}`, description: `Descrição ${key}`, type: 'História', status: 'A fazer', priority: 'Alta',
  points: 0, url: `https://jira.exemplo.com/browse/${key}`, acceptanceCriteria: '', ...over,
});
const setWide = (matches: boolean) => {
  window.matchMedia = (() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as unknown as typeof window.matchMedia;
};
const original = window.matchMedia;

beforeEach(() => { h.fetch.mockResolvedValue({ issues: [issue('AB-1'), issue('AB-2'), issue('AB-3')], total: 3 }); });
afterEach(() => { window.matchMedia = original; });

async function search(onImport = vi.fn()) {
  render(<JiraImportModal open onClose={vi.fn()} onImport={onImport} existingKeys={new Set(['AB-3'])} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Consulta JQL' }), { target: { value: 'sprint = 1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar no Jira' }));
  await screen.findByRole('list', { name: 'Issues encontradas' });
  return onImport;
}

describe('Importar do Jira (Poker): lista das issues', () => {
  it('na tela larga a issue abre ao lado, sem desmarcar nada', async () => {
    setWide(true);
    const onImport = await search();
    expect(within(screen.getByRole('complementary', { name: 'Detalhes de AB-1' })).getByText('Descrição AB-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pré-visualizar AB-2' }));

    expect(within(screen.getByRole('complementary', { name: 'Detalhes de AB-2' })).getByText('Descrição AB-2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Importar 2 tarefas' }));
    await waitFor(() => expect(onImport).toHaveBeenCalled());
    expect(onImport.mock.calls[0][0].map((i: { key: string }) => i.key)).toEqual(['AB-1', 'AB-2']);
  });

  it('na tela estreita o detalhe abre e fecha na própria linha', async () => {
    setWide(false);
    await search();
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pré-visualizar AB-2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher AB-2' }));
    expect(screen.queryByRole('button', { name: 'Recolher AB-2' })).toBeNull();
  });

  it('o que já está na fila aparece, sem como marcar', async () => {
    setWide(true);
    await search();
    const row = screen.getByText('Título AB-3').closest('li')!;
    expect(within(row).getByText('Já na fila')).toBeTruthy();
    expect((within(row).getByRole('checkbox') as HTMLButtonElement).disabled).toBe(true);
  });
});
