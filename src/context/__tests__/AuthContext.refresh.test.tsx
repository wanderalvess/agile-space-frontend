// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const authFetch = vi.fn();
const invalidate = vi.fn();

vi.mock('../../lib/auth-client', () => ({
  authFetch: (...args: unknown[]) => authFetch(...args),
  getAuthToken: () => 'token-de-teste',
  setAuthToken: vi.fn(),
  clearAuthToken: vi.fn(),
  clearUserScopedStorage: vi.fn(),
  rememberSessionUser: vi.fn(),
  tokenUserId: () => 'u1',
  shouldRefreshToken: () => false,
  TOKEN_STORAGE_KEY: 'agileSpace_auth_token',
  UNAUTHORIZED_EVENT: 'agilespace:unauthorized',
}));

vi.mock('../../lib/memberships-store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/memberships-store')>();
  return { ...real, invalidateMyMemberships: () => invalidate() };
});

import { AuthProvider, useAuth } from '../AuthContext';

function res(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

function Probe() {
  const { session, refreshSession } = useAuth();
  return (
    <div>
      <div data-testid="cargo">{session?.jobTitle ?? 'sem cargo'}</div>
      <button type="button" onClick={() => void refreshSession()}>
        reler
      </button>
    </div>
  );
}

/** Aperta "reler" e espera as chamadas e atualizações de estado terminarem. */
async function refresh() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'reler' }));
  });
}

describe('AuthProvider - refreshSession', () => {
  beforeEach(() => {
    authFetch.mockReset();
    invalidate.mockReset();
  });

  it('relê a sessão: o cargo novo aparece sem recarregar a página e os vínculos são invalidados', async () => {
    authFetch
      .mockResolvedValueOnce(res(200, { id: 'u1', token: 't', name: 'Ana', role: 'MEMBER', jobTitle: 'Desenvolvedor(a)' }))
      .mockResolvedValueOnce(res(200, { id: 'u1', token: 't', name: 'Ana', role: 'MEMBER', jobTitle: 'People Lead' }));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('cargo').textContent).toBe('Desenvolvedor(a)'));

    await refresh();

    expect(screen.getByTestId('cargo').textContent).toBe('People Lead');
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('ignora a resposta de outra conta (nunca adota outra pessoa)', async () => {
    authFetch
      .mockResolvedValueOnce(res(200, { id: 'u1', token: 't', name: 'Ana', role: 'MEMBER', jobTitle: 'Desenvolvedor(a)' }))
      .mockResolvedValueOnce(res(200, { id: 'u2', token: 't', name: 'Bia', role: 'ADMIN', jobTitle: 'Admin' }));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('cargo').textContent).toBe('Desenvolvedor(a)'));

    await refresh();

    expect(screen.getByTestId('cargo').textContent).toBe('Desenvolvedor(a)');
  });

  it('falha de rede ou erro do servidor mantém a sessão como estava', async () => {
    authFetch
      .mockResolvedValueOnce(res(200, { id: 'u1', token: 't', name: 'Ana', role: 'MEMBER', jobTitle: 'Desenvolvedor(a)' }))
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce(res(503));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('cargo').textContent).toBe('Desenvolvedor(a)'));

    await refresh();
    await refresh();

    expect(screen.getByTestId('cargo').textContent).toBe('Desenvolvedor(a)');
  });
});
