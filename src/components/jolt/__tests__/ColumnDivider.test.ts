import { describe, it, expect } from 'vitest';
import { DEFAULT_COLS, MIN_COL, moveDivider } from '../ColumnDivider';

describe('moveDivider', () => {
  it('arrastar para a direita alarga o painel da esquerda e estreita o da direita, sem mudar o total', () => {
    const next = moveDivider(DEFAULT_COLS, 0, 100, 1220);
    expect(next[0]).toBeGreaterThan(DEFAULT_COLS[0]);
    expect(next[1]).toBeLessThan(DEFAULT_COLS[1]);
    expect(next[2]).toBe(DEFAULT_COLS[2]);
    expect(next[0] + next[1] + next[2]).toBeCloseTo(DEFAULT_COLS[0] + DEFAULT_COLS[1] + DEFAULT_COLS[2], 6);
  });

  it('nenhum painel fica menor que o mínimo, em qualquer direção', () => {
    const right = moveDivider(DEFAULT_COLS, 1, 5000, 1220);
    expect(right[2]).toBeCloseTo(MIN_COL, 6);
    const left = moveDivider(DEFAULT_COLS, 0, -5000, 1220);
    expect(left[0]).toBeCloseTo(MIN_COL, 6);
    expect(left[0] + left[1] + left[2]).toBeCloseTo(3.2, 6);
  });

  it('a divisória 1 mexe em Spec e Saída e deixa a Entrada quieta', () => {
    const next = moveDivider(DEFAULT_COLS, 1, -60, 1220);
    expect(next[0]).toBe(DEFAULT_COLS[0]);
    expect(next[1]).toBeLessThan(DEFAULT_COLS[1]);
    expect(next[2]).toBeGreaterThan(DEFAULT_COLS[2]);
  });
});
