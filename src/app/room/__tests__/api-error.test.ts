import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ authFetch: vi.fn() }));
vi.mock('@/lib/auth-client', async (orig) => ({ ...(await orig<typeof import('@/lib/auth-client')>()), authFetch: h.authFetch }));
import { pokerApi } from '../api';

afterEach(() => h.authFetch.mockReset());

describe('erro da API da sala', () => {
  it('leva a mensagem do servidor, não o nome do status', async () => {
    h.authFetch.mockResolvedValue(new Response(JSON.stringify({ message: 'O facilitador tirou você desta sala.', error: '403 FORBIDDEN' }), { status: 403 }));
    await expect(pokerApi.joinRoom('R', {})).rejects.toMatchObject({ status: 403, detail: 'O facilitador tirou você desta sala.' });
  });
});
