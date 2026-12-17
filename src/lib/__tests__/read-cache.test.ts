import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedRead, invalidateReads, peekRead } from '../read-cache';
import { squadApi } from '@/app/squad/api';
import * as authClient from '@/lib/auth-client';
import { defaultSprintIdOrActive } from '@/lib/jira-reports';

const ok = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cache curto de leitura', () => {
  it('divide a leitura em andamento e reaproveita a resposta por 30 s', async () => {
    vi.useFakeTimers();
    const loader = vi.fn(async () => 'x');
    const a = cachedRead('k', loader);
    const b = cachedRead('k', loader);
    expect(await a).toBe('x');
    expect(await b).toBe('x');
    expect(loader).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(29_000);
    await cachedRead('k', loader);
    expect(loader).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2_000);
    await cachedRead('k', loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('erro não fica guardado e a última resposta boa continua à mão', async () => {
    await cachedRead('e', async () => 1);
    invalidateReads('e');
    expect(peekRead('e')).toBeUndefined();
    await cachedRead('e', async () => 2);
    const fail = vi.fn(async () => { throw new Error('fora'); });
    invalidateReads('nada');
    vi.useFakeTimers();
    vi.advanceTimersByTime(31_000);
    await expect(cachedRead('e', fail)).rejects.toThrow('fora');
    expect(peekRead('e')).toBe(2);
    await expect(cachedRead('e', async () => 3)).resolves.toBe(3);
  });

  it('invalidar por prefixo apaga só aquela squad', async () => {
    await cachedRead('squad:A:/x', async () => 'a');
    await cachedRead('squad:B:/x', async () => 'b');
    invalidateReads('squad:A:');
    expect(peekRead('squad:A:/x')).toBeUndefined();
    expect(peekRead('squad:B:/x')).toBe('b');
  });
});

describe('squadApi com cache', () => {
  it('a mesma leitura da squad vai ao servidor uma vez; uma escrita da squad faz ler de novo', async () => {
    const spy = vi.spyOn(authClient, 'authFetch').mockImplementation(async () => ok([{ jiraAccountId: 'a' }]));
    await Promise.all([squadApi.getMembers('SQ'), squadApi.getMembers('SQ')]);
    await squadApi.getMembers('SQ');
    expect(spy).toHaveBeenCalledTimes(1);
    await squadApi.deleteMember('SQ', 'a');
    await squadApi.getMembers('SQ');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('escrita de outra squad não apaga o que está guardado desta', async () => {
    const spy = vi.spyOn(authClient, 'authFetch').mockImplementation(async () => ok([]));
    await squadApi.getIssues('SQ');
    await squadApi.deleteMember('OUTRA', 'a');
    await squadApi.getIssues('SQ');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('sincronizar apaga o que está guardado da squad', async () => {
    const spy = vi.spyOn(authClient, 'authFetch').mockImplementation(async () => ok([]));
    await squadApi.getIssues('SQ');
    await squadApi.sync('SQ');
    await squadApi.getIssues('SQ');
    expect(spy).toHaveBeenCalledTimes(3);
  });
});

describe('sprint padrão dos relatórios', () => {
  it('usa a sprint ativa sincronizada enquanto a lista do Jira não chegou', () => {
    expect(defaultSprintIdOrActive(null, '4521')).toBe(4521);
    expect(defaultSprintIdOrActive(undefined, 'x')).toBeNull();
    expect(defaultSprintIdOrActive([{ id: 7, name: 'S7', state: 'ACTIVE' } as never], '4521')).toBe(7);
  });
});
