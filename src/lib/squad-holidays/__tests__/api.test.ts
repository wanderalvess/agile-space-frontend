import { describe, expect, it } from 'vitest';
import { businessDaysBetween, dayFromYmd, setSquadOffDays } from '../../cronograma/dates';
import { expandHolidays, formatHolidayDay, type SquadHoliday } from '../api';

const h = (day: string, label: string | null, recurring: boolean): SquadHoliday => ({ id: day, day, label, recurring });

describe('expandHolidays', () => {
  it('repete o recorrente em cada ano da janela e deixa o pontual só no ano dele', () => {
    const list = [h('2020-12-25', 'Natal', true), h('2026-12-14', 'Ponte', false), h('2025-12-14', 'Ponte antiga', false)];
    expect(expandHolidays(list, '2026-12-07', '2027-01-08')).toEqual([
      { day: '2026-12-14', label: 'Ponte' },
      { day: '2026-12-25', label: 'Natal' },
    ]);
  });

  it('janela que cruza o ano pega os dois anos', () => {
    const list = [h('2024-12-25', 'Natal', true), h('2024-01-01', 'Confraternização', true)];
    expect(expandHolidays(list, '2026-12-21', '2027-01-05').map((x) => x.day)).toEqual(['2026-12-25', '2027-01-01']);
  });

  it('29/02 só em ano bissexto e janela invertida devolve vazio', () => {
    const list = [h('2024-02-29', 'Bissexto', true)];
    expect(expandHolidays(list, '2027-02-01', '2027-03-01')).toEqual([]);
    expect(expandHolidays(list, '2028-02-01', '2028-03-01')).toHaveLength(1);
    expect(expandHolidays(list, '2026-12-10', '2026-12-01')).toEqual([]);
  });
});

describe('formatHolidayDay', () => {
  it('recorrente mostra dia e mês; pontual mostra o ano', () => {
    expect(formatHolidayDay(h('2020-12-25', null, true))).toBe('25/12');
    expect(formatHolidayDay(h('2026-12-14', null, false))).toBe('14/12/2026');
  });
});

describe('dias úteis do Cronograma com feriado da squad', () => {
  it('feriado não conta como dia útil', () => {
    const qui = dayFromYmd(2026, 12, 24);
    const seg = dayFromYmd(2026, 12, 28);
    expect(businessDaysBetween(qui, seg)).toBe(2); // sex 25 e seg 28
    setSquadOffDays([dayFromYmd(2026, 12, 25)]);
    try {
      expect(businessDaysBetween(qui, seg)).toBe(1);
    } finally {
      setSquadOffDays([]);
    }
    expect(businessDaysBetween(qui, seg)).toBe(2);
  });
});
