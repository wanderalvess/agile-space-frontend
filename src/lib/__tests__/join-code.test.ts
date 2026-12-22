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
  it('id de sala (UUID) fica em minúsculas, puro ou no link', () => {
    const id = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
    expect(joinCodeFromInput(id)).toBe(id);
    expect(joinCodeFromInput(id.toUpperCase())).toBe(id);
    expect(joinCodeFromInput(`https://app.espacoagil.com.br/room/${id}`)).toBe(id);
  });
  it('texto vazio devolve vazio', () => {
    expect(joinCodeFromInput('   ')).toBe('');
    expect(joinCodeFromInput('https://app.espacoagil.com.br/')).toBe('');
  });
});
