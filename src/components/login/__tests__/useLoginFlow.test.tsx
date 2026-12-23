// @vitest-environment jsdom
import type React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ register: vi.fn(), getPreview: vi.fn(), params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.params }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ login: vi.fn(), register: mocks.register }) }));
vi.mock('../../../hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../../lib/invite-api', async () => {
  const actual = await vi.importActual<typeof import('../../../lib/invite-api')>('../../../lib/invite-api');
  return { ...actual, inviteApi: { ...actual.inviteApi, getPreview: mocks.getPreview } };
});

import { InviteApiError } from '../../../lib/invite-api';
import { readPendingInvite } from '../../../lib/pending-invite';
import { isJustSignedUp } from '../../../lib/team-welcome';
import { useLoginFlow } from '../useLoginFlow';

const event = { preventDefault: () => {} } as unknown as React.FormEvent;
const TOKEN = 'a'.repeat(32);

async function signUp(activeProjectId: string | null) {
  mocks.register.mockResolvedValue({ name: 'Ana', activeProjectId });
  const { result } = renderHook(() => useLoginFlow());
  act(() => result.current.switchMode('register'));
  act(() => {
    result.current.setters.name('Ana Lima');
    result.current.setters.email('ana.lima@totvs.com.br');
    result.current.setters.password('SenhaForte123');
    result.current.setters.confirm('SenhaForte123');
  });
  await act(async () => { await result.current.handleRegister(event); });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mocks.register.mockReset();
  mocks.getPreview.mockReset();
  mocks.params = new URLSearchParams();
});

describe('useLoginFlow', () => {
  it('cadastro não inventa conta do Jira a partir do e-mail', async () => {
    await signUp('DDWMISSI');
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(mocks.register.mock.calls[0][0]).not.toHaveProperty('jiraAccountId');
  });

  it('o aviso "vinculamos pelo e-mail" só fica armado se o cadastro trouxe uma squad', async () => {
    await signUp('DDWMISSI');
    expect(isJustSignedUp()).toBe(true);
    await signUp(null);
    expect(isJustSignedUp()).toBe(false);
  });

  it('limite de tentativas não faz esquecer o convite; convite inexistente faz', async () => {
    mocks.params = new URLSearchParams({ returnUrl: `/invite/${TOKEN}` });
    mocks.getPreview.mockRejectedValue(new InviteApiError('espere', 429));
    const first = renderHook(() => useLoginFlow());
    await waitFor(() => expect(mocks.getPreview).toHaveBeenCalled());
    await act(async () => {});
    expect(readPendingInvite()).toBe(TOKEN);
    first.unmount();

    mocks.getPreview.mockRejectedValue(new InviteApiError('não existe', 404));
    renderHook(() => useLoginFlow());
    await waitFor(() => expect(readPendingInvite()).toBeNull());
  });
});
