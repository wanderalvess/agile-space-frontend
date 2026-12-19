import { describe, expect, it } from 'vitest';
import { joinCodeFromInput } from '../join-code';

describe('joinCodeFromInput', () => {
  it('código puro vira maiúsculas, sem espaços', () => {
    expect(joinCodeFromInput('  ab12cd ')).toBe('AB12CD');
  });
  it('link da sala devolve o código do fim do caminho', () => {
    expect(joinCodeFromInput('https://app.espacoagil.com.br/room/ab12cd')).toBe('AB12CD');
    expect(joinCodeFromInput('https://app.espacoagil.com.br/retro/AB12CD/?x=1#topo')).toBe('AB12CD');
  });
  it('texto vazio devolve vazio', () => {
    expect(joinCodeFromInput('   ')).toBe('');
    expect(joinCodeFromInput('https://app.espacoagil.com.br/')).toBe('');
  });
});
