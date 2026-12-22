import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEnfeitesLigados } from '@/hooks/useEpoca';
import { blackFriday, epocaDaData, JANELAS, pascoa } from '@/lib/temporadas';
import { FraseDaEpoca, VaralDaEpoca } from '../Enfeite';

const em = (iso: string) => epocaDaData(new Date(iso));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

describe('época pela data de Brasília', () => {
  it.each([
    ['2026-11-30T23:59:00-03:00', undefined],
    ['2026-12-01T00:00:00-03:00', 'Boas festas'],
    ['2026-12-26T02:30:00Z', 'Boas festas'], // ainda 25/12 em Brasília
    ['2026-12-26T00:00:00-03:00', 'Vem aí 2027'],
    ['2027-01-01T02:30:00Z', 'Vem aí 2027'], // ainda 31/12
    ['2027-01-01T00:00:00-03:00', 'Feliz 2027'],
    ['2027-01-05T23:59:00-03:00', 'Feliz 2027'],
    ['2027-01-06T00:00:00-03:00', undefined],
    ['2027-02-09T12:00:00-03:00', 'Bom Carnaval'],
    ['2027-03-28T12:00:00-03:00', 'Feliz Páscoa'],
    ['2027-03-29T12:00:00-03:00', undefined],
    ['2027-06-24T12:00:00-03:00', 'Boas festas juninas'],
    ['2027-10-12T12:00:00-03:00', 'Feliz Dia das Crianças'],
    ['2027-11-26T12:00:00-03:00', 'Semana da Black Friday'],
  ])('%s → %s', (quando, frase) => expect(em(quando)?.frase).toBe(frase));

  it('datas móveis', () => {
    expect([2026, 2027, 2028].map((a) => iso(pascoa(a)))).toEqual(['2026-04-05', '2027-03-28', '2028-04-16']);
    expect([2026, 2027, 2030].map((a) => iso(blackFriday(a)))).toEqual(['2026-11-27', '2027-11-26', '2030-11-29']);
  });

  it('nenhuma janela invade a outra em 30 anos', () => {
    const todas = Array.from({ length: 30 }, (_, i) => 2026 + i)
      .flatMap((a) => JANELAS.map((j) => [j.de(a), j.ate(a)]))
      .sort((x, y) => x[0] - y[0]);
    todas.forEach(([de, ate], i) => {
      expect(ate).toBeGreaterThanOrEqual(de);
      if (i) expect(de).toBeGreaterThan(todas[i - 1][1]);
    });
  });
});

describe('enfeites na tela', () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  function Chave() {
    const [ligado, ligar] = useEnfeitesLigados();
    return <button onClick={() => ligar(!ligado)}>alternar</button>;
  }

  it.each(JANELAS.map((j) => [j.id, j.de(2027)] as const))('%s tem desenho', (_id, ms) => {
    vi.setSystemTime(ms + 15 * 3_600_000);
    render(<VaralDaEpoca />);
    expect(screen.getByTestId('varal-da-epoca').querySelectorAll('g').length).toBe(4);
  });

  it('a pessoa desliga e religa', () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00-03:00'));
    render(<><ul><FraseDaEpoca /></ul><VaralDaEpoca /><Chave /></>);
    expect(screen.getByText('Boas festas')).toBeTruthy();
    fireEvent.click(screen.getByText('alternar'));
    expect(screen.queryByText('Boas festas')).toBeNull();
    expect(screen.queryByTestId('varal-da-epoca')).toBeNull();
    expect(localStorage.getItem('enfeites-epoca')).toBe('off');
    fireEvent.click(screen.getByText('alternar'));
    expect(screen.getByText('Boas festas')).toBeTruthy();
  });

  it('vira sozinho com a aba aberta', () => {
    vi.setSystemTime(new Date('2026-12-25T23:30:00-03:00'));
    render(<ul><FraseDaEpoca /></ul>);
    act(() => { vi.advanceTimersByTime(3_600_000); });
    expect(screen.getByText('Vem aí 2027')).toBeTruthy();
  });

  it('no servidor não desenha nada', () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00-03:00'));
    expect(renderToString(<VaralDaEpoca />)).toBe('');
  });
});
