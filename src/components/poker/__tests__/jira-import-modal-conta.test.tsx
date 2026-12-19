import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  settings: { domain: 'jira.exemplo.com', token: 'tok' } as null | { domain: string; token: string },
  squadId: 'FLUXOTST' as string | null,
  list: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  saveLocal: vi.fn(),
  openProfile: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/hooks/useJiraSettings', () => ({ useJiraSettings: () => ({ settings: h.settings, loading: false }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: h.squadId }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock('@/hooks/useSavedJqls', () => ({ useSavedJqls: () => ({ savedJqls: [], saveJql: h.saveLocal, deleteJql: vi.fn() }) }));
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => h.openProfile }));
vi.mock('@/app/showcase/api', () => ({
  showcaseApi: { listSquadJql: h.list, saveSquadJql: h.save, deleteSquadJql: h.remove },
  isUnavailableError: (e: { status?: number }) => e?.status === 404 || e?.status === 405,
}));
vi.mock('@/services/jiraService', () => ({
  fetchJiraIssues: vi.fn(),
  enrichWithCodificacaoChildren: vi.fn(),
  enrichWithParentContext: vi.fn(),
  parseJiraXml: vi.fn(),
}));

import { JiraImportModal } from '../JiraImportModal';

const query = (over: Record<string, unknown> = {}) => ({
  id: 'q1', squadId: 'FLUXOTST', name: 'Sprint ativa', jql: 'sprint in openSprints()', visibility: 'SQUAD',
  createdBy: 'u2', createdByName: 'Bia', createdAt: '2026-12-01T10:00:00', mine: false, canDelete: false, ...over,
});

beforeEach(() => {
  Object.values(h).forEach((v) => typeof v === 'function' && 'mockReset' in v && (v as ReturnType<typeof vi.fn>).mockReset());
  h.settings = { domain: 'jira.exemplo.com', token: 'tok' };
  h.squadId = 'FLUXOTST';
  h.list.mockResolvedValue([query()]);
});

const renderModal = () => render(<JiraImportModal open onClose={vi.fn()} onImport={vi.fn()} />);

describe('Importar do Jira (Poker): conta e consultas da squad', () => {
  it('sem token não tem campo próprio: leva ao perfil na linha do Jira', () => {
    h.settings = null;
    renderModal();
    expect(screen.queryByLabelText(/Token/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Informar no meu perfil' }));
    expect(h.openProfile).toHaveBeenCalledWith('jira');
  });

  it('as consultas da squad vêm do servidor e preenchem a JQL', async () => {
    renderModal();
    fireEvent.click(await screen.findByRole('button', { name: /Sprint ativa/ }));
    expect((screen.getByRole('textbox', { name: 'Consulta JQL' }) as HTMLTextAreaElement).value).toBe('sprint in openSprints()');
    expect(h.list).toHaveBeenCalledWith('FLUXOTST');
  });

  it('"Para a squad" grava no servidor (a squad vê em qualquer navegador), não no navegador', async () => {
    h.save.mockResolvedValue(query({ id: 'q2', name: 'Bugs', jql: 'type = Bug', mine: true, canDelete: true }));
    renderModal();
    await screen.findByRole('button', { name: /Sprint ativa/ });
    fireEvent.change(screen.getByRole('textbox', { name: 'Consulta JQL' }), { target: { value: 'type = Bug' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar consulta/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Salvar consulta' });
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Bugs' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Para a squad/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.save).toHaveBeenCalledWith({ squadId: 'FLUXOTST', name: 'Bugs', jql: 'type = Bug', visibility: 'SQUAD' }));
    expect(h.saveLocal).not.toHaveBeenCalled();
  });

  it('sem squad ativa a consulta fica só neste navegador, e a janela diz isso', async () => {
    h.squadId = null;
    renderModal();
    fireEvent.change(screen.getByRole('textbox', { name: 'Consulta JQL' }), { target: { value: 'type = Bug' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar consulta/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Salvar consulta' });
    expect(within(dialog).getByText(/fica só neste navegador/)).toBeTruthy();
    expect(within(dialog).queryByRole('radio', { name: /Para a squad/ })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Bugs' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.saveLocal).toHaveBeenCalledWith({ label: 'Bugs', jql: 'type = Bug', isPublic: false }));
    expect(h.save).not.toHaveBeenCalled();
  });
});
