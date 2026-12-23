import { describePeriod, parseMoment } from '../logic';

describe('date-time', () => {
  it('segundos vs milissegundos', () => {
    expect(parseMoment('1700000000')?.getTime()).toBe(1_700_000_000_000);
    expect(parseMoment('1700000000000')?.getTime()).toBe(1_700_000_000_000);
    expect(parseMoment('2026-01-01T00:00:00Z')?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(parseMoment('lixo')).toBeNull();
  });
  it('data brasileira e data sem hora valem no horário local', () => {
    expect(parseMoment('01/02/2024')).toEqual(new Date(2024, 1, 1));
    expect(parseMoment('31/12/2024 23:59')).toEqual(new Date(2024, 11, 31, 23, 59));
    expect(parseMoment('2024-01-15')).toEqual(new Date(2024, 0, 15));
    expect(parseMoment('31/02/2024')).toBeNull();
    expect(parseMoment('01/01/2024 25:00')).toBeNull();
  });
  it('singular no período', () => {
    expect(describePeriod(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T01:01:00Z'))?.text).toBe('1 dia, 1 hora e 1 minuto');
  });
  it('período', () => {
    const r = describePeriod(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-03T05:30:00Z'));
    expect(r?.text).toBe('2 dias, 5 horas e 30 minutos');
  });
});
