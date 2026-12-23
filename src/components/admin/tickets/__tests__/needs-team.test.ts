import { describe, expect, it } from 'vitest';
import { effectiveStatus, needsTeam } from '../ticket-utils';

describe('needsTeam', () => {
  it('conta aberto e mensagem nova de quem abriu; resolvido nunca', () => {
    expect(needsTeam({ status: 'OPEN' })).toBe(true);
    expect(needsTeam({ status: 'IN_PROGRESS', awaitingTeam: true })).toBe(true);
    expect(needsTeam({ status: 'IN_PROGRESS' })).toBe(false);
    expect(needsTeam({ status: 'CLOSED', awaitingTeam: true })).toBe(false);
  });
});

describe('effectiveStatus', () => {
  it('só o aberto muda sozinho, e só com texto', () => {
    expect(effectiveStatus({ current: 'OPEN', picked: null, hasDraft: false })).toBe('OPEN');
    expect(effectiveStatus({ current: 'OPEN', picked: null, hasDraft: true })).toBe('IN_PROGRESS');
    expect(effectiveStatus({ current: 'CLOSED', picked: null, hasDraft: true })).toBe('CLOSED');
    expect(effectiveStatus({ current: 'OPEN', picked: 'CLOSED', hasDraft: true })).toBe('CLOSED');
  });
});
