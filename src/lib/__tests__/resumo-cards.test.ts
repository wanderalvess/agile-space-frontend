import { describe, expect, it } from 'vitest';
import { DEFAULT_SUMMARY_CARDS, availableCards, goalText, goalsOf, resolveSummaryCards, withGoals } from '../resumo-cards';

describe('catálogo do Meu painel', () => {
  it('sem escolha usa o padrão; escolha inválida some e a ordem é a do catálogo', () => {
    expect(resolveSummaryCards(null, false)).toEqual([...DEFAULT_SUMMARY_CARDS]);
    expect(resolveSummaryCards(['parados', 'x', 'concluidos', 'parados', 3], false)).toEqual(['concluidos', 'parados']);
    expect(resolveSummaryCards([], false)).toEqual([]);
  });

  it('membro comum nunca recebe o cartão de horas, nem se estiver guardado', () => {
    expect(availableCards(false).some((c) => c.id === 'horas')).toBe(false);
    expect(resolveSummaryCards(['horas', 'bugs'], false)).toEqual(['bugs']);
    expect(resolveSummaryCards(['horas', 'bugs'], true)).toEqual(['bugs', 'horas']);
  });

  it('metas: ignora lixo, só cartões que aceitam meta, e troca só a squad pedida', () => {
    const stored = { A: { parados: { valor: 2, dono: ' Ana ' }, 'em-andamento': { valor: 3, dono: 'x' }, bugs: { valor: -1, dono: '' } }, B: { bugs: { valor: 1, dono: 'Bia' } } };
    expect(goalsOf(stored, 'A')).toEqual({ parados: { valor: 2, dono: 'Ana' } });
    expect(goalsOf(null, 'A')).toEqual({});
    const next = withGoals(stored, 'A', { bugs: { valor: 0, dono: 'Caio' } });
    expect(next.B).toEqual(stored.B);
    expect(next.A).toEqual({ bugs: { valor: 0, dono: 'Caio' } });
  });

  it('o semáforo vira texto, nunca só cor', () => {
    expect(goalText({ valor: 2, dono: 'Ana', semaforo: 'vermelho' }, 'itens')).toBe('Meta 2 itens · dono: Ana · fora da meta');
    expect(goalText({ valor: 2, dono: null, semaforo: 'verde' }, 'itens')).toBe('Meta 2 itens · dentro da meta');
  });

  it('os cartões novos de horas e capacidade são só da liderança', () => {
    const ids = ['progresso-horas', 'sem-apontamento', 'capacidade'];
    for (const id of ids) {
      expect(availableCards(false).some((c) => c.id === id)).toBe(false);
      expect(availableCards(true).some((c) => c.id === id)).toBe(true);
    }
    expect(resolveSummaryCards(ids, false)).toEqual([]);
    expect(resolveSummaryCards(ids, true)).toEqual(ids);
  });
});
