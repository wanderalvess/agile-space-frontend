// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const listUsersOrThrow = vi.fn();
const getUserSquads = vi.fn();
const changeRole = vi.fn();
const refreshSession = vi.fn();

vi.mock('@/app/users/api', () => ({
  userApi: {
    listUsersOrThrow: (...a: unknown[]) => listUsersOrThrow(...a),
    getUserSquads: (...a: unknown[]) => getUserSquads(...a),
    adminPatchUser: vi.fn(),
  },
}));
vi.mock('@/app/squad/api', () => ({
  teamApi: { changeRole: (...a: unknown[]) => changeRole(...a) },
}));
vi.mock('@/app/admin/api', () => ({ adminApi: { resetUserPassword: vi.fn() } }));
vi.mock('@/context/UserContext', () => ({
  useUserContext: () => ({ userProfile: { id: 'admin-1', name: 'Admin' } }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ refreshSession }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

import { UserExplorer } from '../UserExplorer';

const ana = {
  id: 'u-ana',
  name: 'Ana Souza',
  email: 'ana@totvs.com.br',
  role: 'MEMBER',
  active: true,
  jobTitle: 'Desenvolvedor(a)',
  jiraAccountId: 'jira-ana',
};

beforeEach(() => {
  listUsersOrThrow.mockReset().mockResolvedValue([ana]);
  getUserSquads
    .mockReset()
    .mockResolvedValue([{ squadId: 'DDWMISSI', role: 'Developer', jiraAccountId: 'jira-ana', dbId: 'DDWMISSI_jira-ana' }]);
  changeRole.mockReset().mockResolvedValue({});
  refreshSession.mockReset();
});
afterEach(() => cleanup());

async function openDetails() {
  render(<UserExplorer />);
  const details = await screen.findByRole('button', { name: 'Detalhes de Ana Souza' });
  fireEvent.click(details);
}

describe('UserExplorer - papel da pessoa em cada squad (lugar único)', () => {
  it('o detalhe oferece trocar o papel na squad e explica que o cargo não libera telas', async () => {
    await openDetails();
    expect(await screen.findByRole('combobox', { name: 'Papel de Ana Souza na squad DDWMISSI' })).toBeTruthy();
    expect(screen.getByText(/as telas de liderança seguem o papel na squad/)).toBeTruthy();
    expect(screen.getByText(/o Jira não desfaz/i)).toBeTruthy();
    expect(getUserSquads).toHaveBeenCalledWith('u-ana');
  });

  it('vínculo sem id do Jira aparece só como texto, sem seletor (não há linha do time para trocar)', async () => {
    getUserSquads.mockResolvedValue([{ squadId: 'DDWMISSI', role: 'Developer' }]);
    await openDetails();
    await waitFor(() => expect(screen.getByText(/o Jira não desfaz/i)).toBeTruthy());
    expect(screen.getAllByText(/· Developer/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('combobox', { name: /Papel de Ana Souza na squad/ })).toBeNull();
  });

  it('vínculo sem linha no time (entrou por "Sou eu"/pedido): sem seletor, com o caminho para resolver', async () => {
    getUserSquads.mockResolvedValue([{ squadId: 'DDWMISSI', role: 'Tech Lead', jiraAccountId: 'jira-ana', dbId: null }]);
    await openDetails();
    expect(await screen.findByText(/fora do time da squad: adicione na Equipe para trocar o papel/)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: /Papel de Ana Souza na squad/ })).toBeNull();
  });
});
