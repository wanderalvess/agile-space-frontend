import { describe, expect, it } from 'vitest';
import type { PersonHours, SquadHours } from '../api';
import { cellLabel, dayLabel, formatHours, habitText, statusNote, summarize, zeroOnLastDay } from '../hours-model';

const person = (name: string, hours: Array<number | null>, extra: Partial<PersonHours> = {}): PersonHours => ({
  accountId: name.toLowerCase(),
  name,
  capacityHoursPerDay: null,
  hours,
  total: hours.reduce<number>((a, h) => a + (h ?? 0), 0),
  habit: 'DAILY',
  zeroStreak: 0,
  ...extra,
});

const squad = (id: string, people: PersonHours[], extra: Partial<SquadHours> = {}): SquadHours => ({
  squadId: id,
  name: id,
  jiraProjectKey: id,
  status: 'OK',
  asOf: '2026-12-10T08:12:00-03:00',
  message: null,
  people,
  outsiders: null,
  ...extra,
});

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09'];

describe('formatação', () => {
  it('dia da semana e data em português, sem depender do fuso', () => {
    expect(dayLabel('2026-12-09')).toBe('qua 09/12');
    expect(dayLabel('2026-12-07')).toBe('seg 07/12');
    expect(dayLabel('lixo')).toBe('lixo');
  });

  it('horas: inteiro sem casa, fração com vírgula, nulo vira traço', () => {
    expect(formatHours(6)).toBe('6h');
    expect(formatHours(1.5)).toBe('1,5h');
    expect(formatHours(0)).toBe('0h');
    expect(formatHours(null)).toBe('—');
  });

  it('descrição de célula diz "de 6h" com capacidade e nunca chama não lido de 0h', () => {
    expect(cellLabel('2026-12-09', 3, 6)).toBe('qua 09/12: 3h de 6h');
    expect(cellLabel('2026-12-09', 3, null)).toBe('qua 09/12: 3h');
    expect(cellLabel('2026-12-09', 0, 6)).toBe('qua 09/12: sem lançamento');
    expect(cellLabel('2026-12-09', null, 6)).toContain('não lidas');
  });

  it('hábito descreve o padrão e a lacuna passa na frente', () => {
    expect(habitText({ habit: 'DAILY', zeroStreak: 0 })).toBe('Lança quase todo dia');
    expect(habitText({ habit: 'BATCH', zeroStreak: 0 })).toBe('Lança em poucos dias, de uma vez');
    expect(habitText({ habit: 'NONE', zeroStreak: 5 })).toBe('5 dias úteis sem lançamento');
    expect(habitText({ habit: 'IRREGULAR', zeroStreak: 1 })).toBe('Lança com intervalos');
  });
});

describe('resumo do time', () => {
  it('soma o último dia, conta 0h e calcula a média só sobre o que foi lido', () => {
    const s = summarize(DAYS, [
      squad('A', [person('Ana', [6, 6, 6]), person('Beto', [4, 0, 0], { zeroStreak: 2 })]),
      squad('B', [person('Caio', [null, null, null], { habit: 'UNKNOWN' })], { status: 'NO_TOKEN', asOf: null }),
    ]);
    expect(s.lastDay).toBe('2026-12-09');
    expect(s.lastDayHours).toBe(6);
    expect(s.people).toBe(2); // Caio não foi lido: não conta
    expect(s.zeroLastDay).toBe(1);
    expect(s.avgPerPersonDay).toBeCloseTo((6 + 6 + 6 + 4) / 6);
    expect(s.longGap).toBe(1);
    expect(s.squadsWithProblem).toBe(1);
  });

  it('sem nenhum dado lido a média é nula (a tela mostra traço, não 0h)', () => {
    const s = summarize(DAYS, [squad('A', [person('Ana', [null, null, null])], { status: 'ERROR', asOf: null })]);
    expect(s.avgPerPersonDay).toBeNull();
    expect(s.people).toBe(0);
  });

  it('pessoas com 0h no último dia por squad', () => {
    expect(zeroOnLastDay(DAYS, squad('A', [person('Ana', [6, 6, 0]), person('Beto', [0, 0, 6])]))).toBe(1);
    expect(zeroOnLastDay([], squad('A', []))).toBe(0);
  });
});

describe('aviso de estado da squad', () => {
  it('OK não avisa nada', () => {
    expect(statusNote('OK', null, null)).toBeNull();
  });
  it('dado velho diz a hora do último dado e oferece tentar de novo', () => {
    const n = statusNote('STALE', 'Não consegui ler o Jira agora.', '08:12');
    expect(n?.tone).toBe('warning');
    expect(n?.retry).toBe(true);
    expect(n?.text).toContain('das 08:12');
  });
  it('sem token e sem Jira não oferecem tentar de novo', () => {
    expect(statusNote('NO_TOKEN', null, null)?.retry).toBe(false);
    expect(statusNote('NO_JIRA', null, null)?.retry).toBe(false);
  });
});
