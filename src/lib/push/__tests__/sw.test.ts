import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Ev = Record<string, unknown> & { waitUntil: (p: Promise<unknown>) => void };
const on: Record<string, (e: Ev) => void> = {};
const showNotification = vi.fn().mockResolvedValue(undefined);
const openWindow = vi.fn().mockResolvedValue(undefined);
let janelas: { url: string; focus: () => void }[] = [];

const self = {
  location: { origin: 'https://portal.example.com' },
  skipWaiting: vi.fn(),
  registration: { showNotification },
  clients: { claim: vi.fn(), matchAll: async () => janelas, openWindow },
  addEventListener: (n: string, f: (e: Ev) => void) => { on[n] = f; },
};
new Function('self', fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8'))(self);

async function disparar(nome: string, extra: Record<string, unknown>) {
  let espera: Promise<unknown> = Promise.resolve();
  on[nome]({ ...extra, waitUntil: (p) => { espera = p; } });
  await espera;
}

beforeEach(() => { showNotification.mockClear(); openWindow.mockClear(); janelas = []; });

describe('serviço dos avisos (sw.js)', () => {
  it('mostra o aviso e guarda só endereço do próprio portal', async () => {
    await disparar('push', { data: { json: () => ({ titulo: 'Você recebeu um convite', corpo: 'Toque', url: '/invite/x', tag: 't' }) } });
    expect(showNotification).toHaveBeenCalledWith('Você recebeu um convite', expect.objectContaining({ body: 'Toque', tag: 't', data: { url: 'https://portal.example.com/invite/x' } }));
    for (const url of ['https://evil.com/x', '//evil.com', 'javascript:alert(1)', 42]) {
      await disparar('push', { data: { json: () => ({ url }) } });
      expect(showNotification.mock.lastCall?.[1].data.url).toBe('https://portal.example.com/');
    }
  });

  it('conteúdo ilegível ou ausente ainda mostra um aviso (o navegador exige)', async () => {
    await disparar('push', { data: { json: () => { throw new Error('x'); } } });
    await disparar('push', { data: null });
    expect(showNotification).toHaveBeenCalledTimes(2);
    expect(showNotification.mock.lastCall?.[0]).toBe('Portal Tech V&D');
  });

  it('o toque foca a janela que já está na tela; nunca troca a página de outra', async () => {
    const focus = vi.fn();
    const url = 'https://portal.example.com/invite/x';
    janelas = [{ url: 'https://portal.example.com/poker/1', focus: vi.fn() }];
    const close = vi.fn();
    await disparar('notificationclick', { notification: { close, data: { url } } });
    expect(close).toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith(url);
    expect(janelas[0].focus).not.toHaveBeenCalled();
    janelas.push({ url, focus });
    await disparar('notificationclick', { notification: { close, data: { url } } });
    expect(focus).toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledTimes(1);
  });

  it('não intercepta páginas: sem cache, sem versão velha', () => expect(on.fetch).toBeUndefined());
});
