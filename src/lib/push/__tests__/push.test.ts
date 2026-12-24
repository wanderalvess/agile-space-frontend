import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ situacao: vi.fn(), ligar: vi.fn(), desligar: vi.fn(), testar: vi.fn() }));
vi.mock('../push-api', () => ({ pushApi: api }));

import { conferirAoEntrar, lerRegistro, ligarNesteAparelho, marcarSaida, suporte } from '../push';
import { detectarPlataforma } from '../platform';

let atual: { endpoint: string; toJSON: () => object; unsubscribe: ReturnType<typeof vi.fn> } | null;
const nova = (endpoint: string) => ({ endpoint, toJSON: () => ({ endpoint, keys: {} }), unsubscribe: vi.fn(async () => { atual = null; return true; }) });
const subscribe = vi.fn();
const permissao = { permission: 'granted', requestPermission: vi.fn() };

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  atual = null;
  permissao.permission = 'granted';
  permissao.requestPermission.mockResolvedValue('granted');
  subscribe.mockImplementation(async () => (atual ??= nova('e1')));
  const reg = { pushManager: { subscribe, getSubscription: async () => atual } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: vi.fn(), ready: Promise.resolve(reg), getRegistration: async () => reg } });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', permissao);
  api.ligar.mockResolvedValue({ id: 'a1' });
  api.desligar.mockResolvedValue(undefined);
  api.situacao.mockResolvedValue({ disponivel: true, chavePublica: 'AQID', aparelhos: [{ id: 'a1' }] });
});

describe('avisos no aparelho', () => {
  it('ligar pede permissão, assina e guarda de quem é', async () => {
    await ligarNesteAparelho('ana', 'AQID');
    expect(api.ligar).toHaveBeenCalledWith({ endpoint: 'e1', keys: {} }, expect.any(String));
    expect(lerRegistro()).toEqual({ userId: 'ana', id: 'a1', endpoint: 'e1' });
  });

  it('sem permissão nada é gravado', async () => {
    permissao.requestPermission.mockResolvedValue('denied');
    await expect(ligarNesteAparelho('ana', 'AQID')).rejects.toThrow('bloqueou');
    expect(api.ligar).not.toHaveBeenCalled();
    permissao.permission = 'denied';
    expect(suporte()).toBe('bloqueado');
  });

  it('assinatura feita com outra chave é refeita', async () => {
    atual = nova('velha');
    const velha = atual;
    subscribe.mockRejectedValueOnce(new DOMException('x', 'InvalidStateError'));
    await ligarNesteAparelho('ana', 'AQID');
    expect(velha.unsubscribe).toHaveBeenCalled();
    expect(lerRegistro()?.endpoint).toBe('e1');
  });

  it('saiu e a mesma pessoa voltou: religa; com tudo igual, nem chama o servidor', async () => {
    await ligarNesteAparelho('ana', 'AQID');
    api.ligar.mockClear();
    await conferirAoEntrar('ana');
    expect(api.situacao).not.toHaveBeenCalled();
    marcarSaida();
    api.situacao.mockResolvedValue({ disponivel: true, chavePublica: 'AQID', aparelhos: [] });
    await conferirAoEntrar('ana');
    expect(api.ligar).toHaveBeenCalledTimes(1);
    expect(lerRegistro()?.religar).toBeUndefined();
  });

  it('outra pessoa entrou no mesmo navegador: os avisos da anterior param aqui', async () => {
    await ligarNesteAparelho('ana', 'AQID');
    const dela = atual;
    marcarSaida();
    await conferirAoEntrar('bob');
    expect(dela?.unsubscribe).toHaveBeenCalled();
    expect(lerRegistro()).toBeNull();
    expect(api.ligar).toHaveBeenCalledTimes(1);
  });

  it('endereço trocado e aparelho removido em outro lugar: não religa sozinho', async () => {
    await ligarNesteAparelho('ana', 'AQID');
    atual = nova('e2');
    api.situacao.mockResolvedValue({ disponivel: true, chavePublica: 'AQID', aparelhos: [] });
    await conferirAoEntrar('ana');
    expect(api.ligar).toHaveBeenCalledTimes(1);
    expect(lerRegistro()).toBeNull();
  });
});

describe('plataforma', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1', 5, 'iphone', 'Safari no iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/17.0 Safari/605.1', 5, 'iphone', 'Safari no iPad'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/17.0 Safari/605.1', 0, 'computador', 'Safari no Mac'],
    ['Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', 5, 'android', 'Chrome no Android'],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0', 0, 'computador', 'Edge no Windows'],
  ])('%s', (ua, toques, sistema, nome) => {
    expect(detectarPlataforma(ua, toques)).toMatchObject({ sistema, nome });
  });
});
