import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/verify-auth', () => ({ requireAuth: vi.fn(async () => ({ uid: 'u1' })) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn(() => true) }));

import { NextRequest } from 'next/server';
import { POST as content } from '../content/route';
import { POST as search } from '../search/route';
import { POST as testcase } from '../../jira/testcase/route';

const HOST = '93.184.216.34'; // IP público literal: não depende de DNS
const call = (route: typeof content, body: unknown) => route(new NextRequest('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }));
const fetchMock = vi.fn();

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.unstubAllGlobals());

describe('token de fora recusado (401 do TDN ou do Jira)', () => {
  it.each([
    ['conteúdo do TDN', content, { baseUrl: HOST, token: 't', pageId: '1' }, /TDN recusou o seu token/],
    ['busca do TDN', search, { baseUrl: HOST, token: 't', query: 'x' }, /TDN recusou o seu token/],
    ['caso de teste do Jira', testcase, { domain: HOST, pat: 't', testCaseKey: 'A-T1' }, /Jira recusou o seu token/],
  ])('%s: não vira 401, que encerraria a sessão do portal', async (_nome, route, body, message) => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    const res = await call(route as typeof content, body);
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(message);
  });

  it('as outras falhas mantêm o status', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));
    expect((await call(content, { baseUrl: HOST, token: 't', pageId: '1' })).status).toBe(404);
  });
});
