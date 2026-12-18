import { describe, expect, it } from 'vitest';
import { MINHAS_SQUADS_HREF, linkWithSquad, squadAvisosHref } from '../squad-link';

describe('links de tela da squad levam a squad', () => {
  it('acrescenta ?squadId= em telas da squad', () => {
    expect(linkWithSquad('/acompanhamento', 'ALFA')).toBe('/acompanhamento?squadId=ALFA');
    expect(linkWithSquad('/squad/metricas?pergunta=discrepancias', 'ALFA')).toBe('/squad/metricas?pergunta=discrepancias&squadId=ALFA');
    expect(linkWithSquad('/squad', 'ALFA')).toBe('/squad?squadId=ALFA');
  });

  it('mantém o fragmento no fim', () => {
    expect(linkWithSquad('/squad/configuracoes/avisos#chat', 'B')).toBe('/squad/configuracoes/avisos?squadId=B#chat');
  });

  it('não troca a squad que o link já traz', () => {
    expect(linkWithSquad('/acompanhamento?squadId=BETA', 'ALFA')).toBe('/acompanhamento?squadId=BETA');
  });

  it('deixa como está: sem squad, fora da área Squad ou externo', () => {
    expect(linkWithSquad('/acompanhamento', null)).toBe('/acompanhamento');
    expect(linkWithSquad('/retro/abc', 'ALFA')).toBe('/retro/abc');
    expect(linkWithSquad('/squadrao', 'ALFA')).toBe('/squadrao');
    expect(linkWithSquad('https://x.com/squad', 'ALFA')).toBe('https://x.com/squad');
    expect(linkWithSquad('//x.com/squad', 'ALFA')).toBe('//x.com/squad');
  });

  it('codifica o id', () => {
    expect(squadAvisosHref('A B')).toBe('/squad/configuracoes/avisos?squadId=A+B');
  });

  it('Minhas squads aponta para Meu espaço com a âncora', () => {
    expect(MINHAS_SQUADS_HREF).toBe('/workspace?aba=conta&sub=notificacoes#minhas-squads');
  });
});
