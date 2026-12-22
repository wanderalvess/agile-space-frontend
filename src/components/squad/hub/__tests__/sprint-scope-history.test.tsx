import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SprintScopeHistoryBody } from '../SprintScopeHistory';
import { percentLabel, scopeReading, type SprintChange } from '@/lib/sprint-photo';

const H = 3600;

function sprint(o: Partial<SprintChange> = {}): SprintChange {
  return {
    sprintId: '10', sprintName: 'Sprint 10', sprintStart: null, sprintEnd: null, active: false, endKind: 'FIM',
    startCount: 3, startSec: 18 * H, endCount: 3, endSec: 22 * H,
    addedCount: 1, addedSec: 5 * H, removedCount: 1, removedSec: 4 * H, changedCount: 1, changedAbsSec: 3 * H,
    growthPct: 22.2, churnPct: 66.7, ...o,
  };
}

describe('histórico do escopo: textos', () => {
  it('formata percentual com e sem sinal, e traço sem número', () => {
    expect(percentLabel(22.2)).toBe('22,2%');
    expect(percentLabel(22.2, true)).toBe('+22,2%');
    expect(percentLabel(-10, true)).toBe('−10%');
    expect(percentLabel(0, true)).toBe('0%');
    expect(percentLabel(null)).toBe('—');
  });

  it('a conclusão usa a média das sprints com número e ignora as sem horas no início', () => {
    const text = scopeReading([sprint({ churnPct: 20, growthPct: 10 }), sprint({ churnPct: 40, growthPct: 30 }), sprint({ churnPct: null, growthPct: null })]);
    expect(text).toContain('30%');
    expect(text).toContain('2 sprints');
    expect(text).toContain('cresceu 20%');
  });

  it('sem sprint comparável diz que ainda não dá para concluir', () => {
    expect(scopeReading([])).toMatch(/Ainda não há sprint/);
  });

  it('total que caiu ou ficou igual tem frase própria', () => {
    expect(scopeReading([sprint({ churnPct: 10, growthPct: -5 })])).toContain('caiu 5%');
    expect(scopeReading([sprint({ churnPct: 0, growthPct: 0 })])).toContain('ficou igual');
  });
});

describe('SprintScopeHistoryBody', () => {
  it('mostra uma linha por sprint, com entrou, saiu, estimativa e o quanto o escopo mexeu', () => {
    render(<SprintScopeHistoryBody rows={[sprint()]} />);
    expect(screen.getByText('Sprint 10')).toBeTruthy();
    expect(screen.getByText('1 · +5 h')).toBeTruthy();
    expect(screen.getByText('1 · −4 h')).toBeTruthy();
    expect(screen.getByText('66,7%')).toBeTruthy();
    expect(screen.getByText('+22,2%')).toBeTruthy();
  });

  it('sprint sem foto do fim não inventa números', () => {
    render(<SprintScopeHistoryBody rows={[sprint({ endKind: null, growthPct: null, churnPct: null })]} />);
    expect(screen.getByText(/sem foto do fim, não dá para comparar/)).toBeTruthy();
  });

  it('sem sprint nenhuma só mostra a conclusão e a nota', () => {
    render(<SprintScopeHistoryBody rows={[]} />);
    expect(screen.getByText(/Ainda não há sprint/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
