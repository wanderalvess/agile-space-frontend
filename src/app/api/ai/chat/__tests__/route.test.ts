import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock('ai', () => ({ generateText }));
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => ({}) }));
vi.mock('@ai-sdk/openai-compatible', () => ({ createOpenAICompatible: () => () => ({}) }));
vi.mock('@/lib/embeddings', () => ({ embedText: vi.fn(async () => [0]) }));
vi.mock('@/lib/verify-auth', () => ({ requireAuth: vi.fn(async () => ({ uid: 'u1' })) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn(() => true) }));

import { NextRequest } from 'next/server';
import { POST } from '../route';

/** A chave vem do backend, com o token da pessoa; a que vier da página é ignorada. */
const call = (chave?: string, body: object = {}) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(String(url).endsWith('/knowledge/ai-settings/chave') ? { chave: chave ?? '' } : { content: [] }), { status: 200 })));
  return POST(new NextRequest('http://localhost/api/ai/chat', {
    method: 'POST',
    headers: { Authorization: 'Bearer t' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'oi' }], ...body }),
  }));
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GOOGLE_API_KEY', '');
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', '');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  generateText.mockReset();
});

describe('POST /api/ai/chat: problema de chave não derruba a sessão', () => {
  it.each([[undefined], ['sk-ant-abc'], ['sk-abc']])('chave %j: 422 com a explicação, nunca 401', async (key) => {
    const res = await call(key);
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/chave/i);
    expect(generateText).not.toHaveBeenCalled();
  });

  it('chave recusada pelo Google e cota esgotada viram frases em português', async () => {
    generateText.mockRejectedValue(Object.assign(new Error('API key not valid. Please pass a valid API key.'), { statusCode: 400 }));
    let res = await call('AIza-teste');
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/Google recusou a sua chave/);

    generateText.mockRejectedValue(Object.assign(new Error('quota'), { statusCode: 429 }));
    res = await call('AIza-teste');
    expect((await res.json()).message).toMatch(/limite de uso/);
  });

  it('chave mandada pela página não vale', async () => {
    expect((await call(undefined, { apiKey: 'AIza-da-pagina' })).status).toBe(422);
    expect(generateText).not.toHaveBeenCalled();
  });

  it('outra falha continua 500', async () => {
    generateText.mockRejectedValue(new Error('caiu'));
    expect((await call('AIza-teste')).status).toBe(500);
  });
});
