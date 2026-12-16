import { describe, expect, it } from 'vitest';
import { isImportRowMe } from '@/lib/import-identity';

describe('isImportRowMe', () => {
  const me = { id: 'u1', email: 'Eu@x.com', jiraAccountId: 'JIRAUSER7' };

  it('reconhece por vínculo, e-mail (sem caixa) ou conta do Jira', () => {
    expect(isImportRowMe(me, { userId: 'u1' })).toBe(true);
    expect(isImportRowMe(me, { email: 'eu@X.com' })).toBe(true);
    expect(isImportRowMe(me, { jiraAccountId: 'jirauser7' })).toBe(true);
  });

  it('linha sem e-mail (oculto no Jira) ainda é reconhecida pela conta', () => {
    expect(isImportRowMe(me, { email: null, jiraAccountId: 'JIRAUSER7' })).toBe(true);
  });

  it('outra pessoa, ou sem nada em comum, não é você; vazio nunca casa com vazio', () => {
    expect(isImportRowMe(me, { userId: 'u2', email: 'outro@x.com', jiraAccountId: 'JIRAUSER8' })).toBe(false);
    expect(isImportRowMe({ id: null, email: '', jiraAccountId: '' }, { userId: null, email: '', jiraAccountId: '' })).toBe(false);
    expect(isImportRowMe(null, { userId: 'u1' })).toBe(false);
  });
});
