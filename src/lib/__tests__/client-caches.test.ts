import { afterEach, describe, expect, it } from 'vitest';
import { cachedRead, peekRead } from '../read-cache';
import { clearAuthToken, setAuthToken } from '../auth-client';
import { formatDays } from '../jira-conclusions';

const jwt = (sub: string) => `x.${btoa(JSON.stringify({ sub, iat: 1, exp: 9999999999 })).replace(/=+$/, '')}.y`;

afterEach(() => localStorage.clear());

describe('caches do navegador e a conta logada', () => {
  it('outra conta na mesma aba apaga as leituras guardadas; renovar o token da mesma conta não', async () => {
    setAuthToken(jwt('lider'));
    await cachedRead('squad:S:/members', async () => ['do líder']);
    setAuthToken(jwt('lider'));
    expect(peekRead('squad:S:/members')).toEqual(['do líder']);
    setAuthToken(jwt('membro'));
    expect(peekRead('squad:S:/members')).toBeUndefined();
  });

  it('sair apaga as leituras guardadas', async () => {
    setAuthToken(jwt('a'));
    await cachedRead('squad:S:/issues', async () => [1]);
    clearAuthToken();
    expect(peekRead('squad:S:/issues')).toBeUndefined();
  });
});

describe('tempo de ciclo perto de um dia', () => {
  it('0,99 dia vira 1 dia, não "24 h"; 1,004 vira "1 dia"', () => {
    expect(formatDays(0.99)).toBe('1 dia');
    expect(formatDays(1.004)).toBe('1 dia');
    expect(formatDays(0.5)).toBe('12 h');
  });
});
