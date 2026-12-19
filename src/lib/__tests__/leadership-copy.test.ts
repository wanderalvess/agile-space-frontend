import { describe, expect, it } from 'vitest';
import { leadershipOnlyEdit, leadershipOnlyView } from '../leadership-copy';

describe('leadership-copy', () => {
  it('uma frase só para ver e uma para alterar', () => {
    expect(leadershipOnlyView()).toBe('Só a liderança da squad vê isto.');
    expect(leadershipOnlyEdit()).toBe('Só a liderança da squad altera isto.');
  });
  it('o complemento diz o quê', () => {
    expect(leadershipOnlyView('as métricas por papel')).toBe('Só a liderança da squad vê as métricas por papel.');
    expect(leadershipOnlyEdit('a capacidade')).toBe('Só a liderança da squad altera a capacidade.');
  });
});
