import { describe, expect, it } from 'vitest';
import { readRitualJoin } from '../ritual-join';

const ID = '3f9a2c71-5d0e-4b86-a1c4-7e2d8b90f315';
const href = (raw: string, current: Parameters<typeof readRitualJoin>[1] = 'poker') => {
  const r = readRitualJoin(raw, current);
  return r.state === 'ok' ? r.href : r.state;
};

describe('entrar com código ou link de qualquer ritual', () => {
  it('o link manda, não a tela em que a pessoa está', () => {
    expect(href(`https://x.com/retro/${ID.toUpperCase()}?a=1`)).toBe(`/retro/${ID}`);
    expect(href('https://x.com/showcase/AbC123?resumo=1')).toBe('/showcase/AbC123');
    expect(href(`x.com/room/${ID}`, 'retro')).toBe(`/room/${ID}`);
    expect(href(`/brainstorming/${ID}/`, 'health')).toBe(`/brainstorming/${ID}`);
    expect(href(`https://x.com/health-check/${ID}#topo`)).toBe(`/health-check/${ID}`);
    expect(href(`https://x.com/action-plan/${ID}`)).toBe(`/action-plan/${ID}`);
  });

  it('pesquisa livre: relatório e página de responder não viram sala de radar', () => {
    expect(href(`https://x.com/health-check/livre/${ID}`, 'health')).toBe(`/health-check/livre/${ID}`);
    expect(href(`https://x.com/pesquisas/${ID}`, 'health')).toBe(`/health-check/livre/${ID}`);
    expect(href(`https://x.com/pesquisa/${ID}`, 'health')).toBe(`/pesquisa/${ID}`);
    expect(href('https://x.com/pesquisas/nova', 'health')).toBe('invalid');
    expect(href('https://x.com/health-check/livre/', 'health')).toBe('invalid');
  });

  it('código puro vale para o ritual da tela, com a caixa certa de cada um', () => {
    expect(href(' ab12 ', 'poker')).toBe('/room/AB12');
    expect(href('ab12', 'retro')).toBe('/retro/AB12');
    expect(href('AbC123', 'showcase')).toBe('/showcase/AbC123');
    expect(href(ID.toUpperCase(), 'poker')).toBe(`/room/${ID}`);
  });

  it('convite colado inteiro funciona', () => {
    expect(href(`Plano "X": confira. Link: https://x.com/action-plan/${ID}.`)).toBe(`/action-plan/${ID}`);
    expect(href(`o código é ${ID}`, 'action-plan')).toBe(`/action-plan/${ID}`);
  });

  it('vazio e texto solto não abrem nada', () => {
    expect(href('   ')).toBe('empty');
    expect(href('duas palavras')).toBe('invalid');
    expect(href('https://x.com/')).toBe('invalid');
    expect(href('https://x.com/room/')).toBe('invalid');
  });
});
