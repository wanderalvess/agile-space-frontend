import { describe, expect, it } from 'vitest';
import { sprintHeaderLine, syncedLabel } from '../squad-header';

describe('linha da sprint no cabeçalho', () => {
  const now = new Date(2026, 11, 3, 10); // qui 03/12/2026

  it('nome, datas e dia N de M', () => {
    expect(sprintHeaderLine({ sprintName: 'Sprint 12', start: '2026-12-01', end: '2026-12-14', now })).toBe('Sprint 12 · 01/12 a 14/12 · dia 3 de 10');
  });

  it('acrescenta "Sprint" quando o nome não começa assim', () => {
    expect(sprintHeaderLine({ sprintName: 'Alfa', start: '2026-12-01', end: '2026-12-14', now })).toContain('Sprint Alfa ·');
  });

  it('sem datas só o nome; sem nada, vazio', () => {
    expect(sprintHeaderLine({ sprintName: 'Sprint 12' })).toBe('Sprint 12');
    expect(sprintHeaderLine({})).toBe('');
  });

  it('sprint que ainda não começou não mostra o dia; a encerrada mostra o último', () => {
    expect(sprintHeaderLine({ sprintName: 'Sprint 13', start: '2026-12-15', end: '2026-12-28', now })).toBe('Sprint 13 · 15/12 a 28/12');
    expect(sprintHeaderLine({ sprintName: 'Sprint 11', start: '2026-11-16', end: '2026-11-27', now })).toBe('Sprint 11 · 16/11 a 27/11 · dia 10 de 10');
  });
});

describe('estado da sincronização', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  it('sem data ou inválida', () => {
    expect(syncedLabel(null, now)).toBe('ainda não sincronizado com o Jira');
    expect(syncedLabel(undefined, now)).toBe('ainda não sincronizado com o Jira');
    expect(syncedLabel('lixo', now)).toBe('ainda não sincronizado com o Jira');
  });
  it('agora, minutos, horas e dias', () => {
    expect(syncedLabel('2026-12-14T11:59:40Z', now)).toBe('Sincronizado agora');
    expect(syncedLabel('2026-12-14T11:30:00Z', now)).toBe('Sincronizado há 30 min');
    expect(syncedLabel('2026-12-14T00:00:00Z', now)).toBe('Sincronizado há 12 h');
    expect(syncedLabel('2026-12-10T12:00:00Z', now)).toBe('Sincronizado há 4 d');
  });
});
