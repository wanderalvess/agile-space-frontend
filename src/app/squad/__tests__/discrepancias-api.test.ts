import { beforeEach, describe, expect, it, vi } from 'vitest';

const authFetch = vi.fn();
vi.mock('@/lib/auth-client', () => ({ authFetch: (...a: unknown[]) => authFetch(...a) }));

import { discrepanciasApi } from '../discrepancias-api';

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

beforeEach(() => authFetch.mockReset());

describe('discrepanciasApi: formato real da resposta do servidor', () => {
  it('a prévia vem em "previa" e não envia nada (confirmar: false)', async () => {
    authFetch.mockResolvedValue(ok({ confirmado: false, previa: [{ chave: 'A-1', texto: 'Oi', seraPulada: false }], resultados: [] }));
    const r = await discrepanciasApi.preview('S', ['A-1'], 'SEM_ESTIMATIVA');
    expect(r).toEqual([{ chave: 'A-1', texto: 'Oi', seraPulada: false }]);
    expect(JSON.parse(authFetch.mock.calls[0][1].body)).toEqual({ chaves: ['A-1'], tipo: 'SEM_ESTIMATIVA', confirmar: false });
  });

  it('o envio lê "resultados" e manda confirmar: true', async () => {
    authFetch.mockResolvedValue(ok({ confirmado: true, previa: [], resultados: [{ chave: 'A-1', resultado: 'NOTIFICADA', mensagem: 'ok' }] }));
    const r = await discrepanciasApi.send('S', ['A-1'], 'SEM_ESTIMATIVA');
    expect(r).toEqual([{ chave: 'A-1', resultado: 'NOTIFICADA', mensagem: 'ok' }]);
    expect(JSON.parse(authFetch.mock.calls[0][1].body).confirmar).toBe(true);
  });

  it('resposta sem a lista vira lista vazia, não erro', async () => {
    authFetch.mockResolvedValue(ok({ confirmado: false }));
    expect(await discrepanciasApi.preview('S', ['A-1'], 'X')).toEqual([]);
  });
});
