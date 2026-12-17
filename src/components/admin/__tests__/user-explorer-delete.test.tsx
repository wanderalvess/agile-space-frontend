// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({
  listUsersOrThrow: vi.fn(),
  deleteUser: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/app/users/api', () => ({
  userApi: { listUsersOrThrow: (...a: unknown[]) => h.listUsersOrThrow(...a), getUserSquads: vi.fn().mockResolvedValue([]), adminPatchUser: vi.fn() },
}));
vi.mock('@/app/squad/api', () => ({ teamApi: { changeRole: vi.fn() } }));
vi.mock('@/app/admin/api', () => ({
  adminApi: {
    resetUserPassword: vi.fn(),
    getPermissions: vi.fn().mockResolvedValue({ catalog: [], byUser: {} }),
    setPermission: vi.fn(),
    deleteUser: (...a: unknown[]) => h.deleteUser(...a),
  },
}));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ userProfile: { id: 'admin-1', name: 'Admin' } }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ refreshSession: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: h.toastSuccess, error: h.toastError } }));
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));

import { UserExplorer } from '../UserExplorer';

const ativa = { id: 'u-ana', name: 'Ana Souza', email: 'ana@totvs.com.br', role: 'MEMBER', active: true };
const inativa = { id: 'u-bia', name: 'Bia Lima', email: 'BIA@totvs.com.br', role: 'MEMBER', active: false };
const eu = { id: 'admin-1', name: 'Admin', email: 'admin@totvs.com.br', role: 'ADMIN', active: false };

beforeEach(() => {
  h.listUsersOrThrow.mockReset().mockResolvedValue([ativa, inativa, eu]);
  h.deleteUser.mockReset().mockResolvedValue({ id: 'u-bia', email: 'BIA@totvs.com.br', removidos: {} });
  h.toastSuccess.mockReset();
  h.toastError.mockReset();
});
afterEach(() => cleanup());

describe('Admin › Usuários › Apagar conta', () => {
  it('só conta inativa tem "Apagar", e nunca a própria', async () => {
    render(<UserExplorer />);
    await screen.findByRole('button', { name: 'Apagar a conta de Bia Lima' });
    expect(screen.queryByRole('button', { name: 'Apagar a conta de Ana Souza' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apagar a conta de Admin' })).toBeNull();
  });

  it('confirma só com o e-mail digitado (sem diferenciar maiúsculas) e tira a conta da lista', async () => {
    render(<UserExplorer />);
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar a conta de Bia Lima' }));
    const apagar = screen.getByRole('button', { name: 'Apagar de vez' }) as HTMLButtonElement;
    expect(apagar.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'E-mail da conta a apagar' }), { target: { value: 'outra@totvs.com.br' } });
    expect(apagar.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'E-mail da conta a apagar' }), { target: { value: ' bia@totvs.com.br ' } });
    expect(apagar.disabled).toBe(false);
    fireEvent.click(apagar);
    await waitFor(() => expect(h.deleteUser).toHaveBeenCalledWith('u-bia'));
    await waitFor(() => expect(screen.queryByText('Bia Lima')).toBeNull());
    expect(h.toastSuccess).toHaveBeenCalledWith('Conta apagada', expect.anything());
  });

  it('erro do servidor aparece e a conta continua na lista', async () => {
    h.deleteUser.mockRejectedValue(new Error('Desative a conta antes de apagar.'));
    render(<UserExplorer />);
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar a conta de Bia Lima' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'E-mail da conta a apagar' }), { target: { value: 'BIA@totvs.com.br' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apagar de vez' }));
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(screen.getAllByText('Bia Lima').length).toBeGreaterThan(0);
  });
});
