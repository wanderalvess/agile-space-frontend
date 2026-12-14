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
const getPermissions = vi.fn();
const setPermission = vi.fn();
vi.mock('@/app/admin/api', () => ({
  adminApi: { resetUserPassword: vi.fn(), getPermissions: (...a: unknown[]) => getPermissions(...a), setPermission: (...a: unknown[]) => setPermission(...a) },
}));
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
  getPermissions.mockReset().mockResolvedValue({
    catalog: [{ key: 'CRIAR_EQUIPES', label: 'Pode criar equipes', description: 'Cria ou importa uma equipe nova.' }],
    byUser: {},
  });
  setPermission.mockReset().mockResolvedValue(['CRIAR_EQUIPES']);
  refreshSession.mockReset();
});
afterEach(() => cleanup());

async function openDetails() {
  render(<UserExplorer />);
  const details = await screen.findByRole('button', { name: 'Detalhes de Ana Souza' });
  fireEvent.click(details);
}

describe('UserExplorer - o papel na squad é da Equipe, não desta tela', () => {
  it('o detalhe mostra o papel de cada squad só para leitura e aponta para a Equipe', async () => {
    await openDetails();
    expect((await screen.findAllByText(/· Developer/, undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect(screen.getByText(/abra a Equipe da\s+squad/)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: /Papel de Ana Souza na squad/ })).toBeNull();
    expect(changeRole).not.toHaveBeenCalled();
    expect(getUserSquads).toHaveBeenCalledWith('u-ana');
  });

  it('sem coluna nem linha de Cargo e sem filtro por cargo', async () => {
    await openDetails();
    await screen.findAllByText(/· Developer/, undefined, { timeout: 5000 });
    expect(screen.queryByRole('columnheader', { name: 'Cargo' })).toBeNull();
    expect(screen.queryByText('Cargo')).toBeNull();
    expect(screen.queryByLabelText('Filtrar por cargo')).toBeNull();
    expect(screen.getByLabelText('Filtrar por nível de acesso')).toBeTruthy();
  });

  it('permissão "Pode criar equipes" é ligada no detalhe e vai ao servidor', async () => {
    await openDetails();
    const toggle = await screen.findByRole('switch', { name: 'Pode criar equipes: Ana Souza' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    await waitFor(() => expect(setPermission).toHaveBeenCalledWith('u-ana', 'CRIAR_EQUIPES', true));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Pode criar equipes: Ana Souza' }).getAttribute('aria-checked')).toBe('true'));
  });
});
