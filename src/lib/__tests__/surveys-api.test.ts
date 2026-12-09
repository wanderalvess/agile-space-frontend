import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ authFetch: vi.fn() }));
vi.mock('../auth-client', () => ({ authFetch: (...a: unknown[]) => h.authFetch(...a) }));

import { getBrowserToken, markAnswered, publicSurveysApi, surveysApi, wasAnswered } from '../surveys-api';

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  h.authFetch.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('API de pesquisas', () => {
  it('a resposta anônima vai pelo endpoint público, sem credenciais, e nunca pelo authFetch', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({}, 201));
    await publicSurveysApi.respondAnonymous('s1', [{ questionKey: 'q', value: '4' }]);
    expect(h.authFetch).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/public\/surveys\/s1\/responses$/);
    expect(init.credentials).toBe('omit');
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    const body = JSON.parse(init.body as string);
    expect(body.answers).toEqual([{ questionKey: 'q', value: '4' }]);
    expect(body.token).toBe(getBrowserToken('s1'));
    expect(Object.keys(body).sort()).toEqual(['answers', 'token']);
  });

  it('o token do navegador é estável por pesquisa e diferente entre pesquisas', () => {
    const a = getBrowserToken('s1');
    expect(a).toHaveLength(48);
    expect(getBrowserToken('s1')).toBe(a);
    expect(getBrowserToken('s2')).not.toBe(a);
  });

  it('lembra neste navegador que a pesquisa foi respondida', () => {
    expect(wasAnswered('s1')).toBe(false);
    markAnswered('s1');
    expect(wasAnswered('s1')).toBe(true);
    expect(wasAnswered('s2')).toBe(false);
  });

  it('o resto usa o login (authFetch) e devolve a mensagem do servidor em erro 4xx', async () => {
    h.authFetch.mockResolvedValueOnce(ok([{ id: 's1' }]));
    expect(await surveysApi.list()).toEqual([{ id: 's1' }]);
    h.authFetch.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Você não tem acesso ao relatório desta pesquisa.' }), { status: 403 }));
    await expect(surveysApi.report('s1')).rejects.toThrow('Você não tem acesso ao relatório desta pesquisa.');
  });
});
