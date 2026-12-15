import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResumoCardView } from '../ResumoCard';
import type { ResumoCardData } from '@/lib/resumo-cards';

const base: ResumoCardData = {
  id: 'parados', titulo: 'Itens parados', estado: 'ok', valor: 3, unidade: 'itens', janela: 'hoje',
  conclusao: '3 itens hoje, 1 a mais que o dia anterior.', variacao: { ontem: 1, sprintAnterior: null }, meta: null, itens: [],
};

describe('ResumoCardView', () => {
  it('sem base mostra "Sem dado" e nunca um zero', () => {
    render(<ResumoCardView card={{ ...base, estado: 'sem-dado', valor: null, conclusao: 'Sem dado: ainda não há retrato.' }} />);
    expect(screen.getByText('Sem dado')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('mostra variação, conclusão e a meta com dono em texto', () => {
    render(<ResumoCardView card={{ ...base, meta: { valor: 1, dono: 'Ana', semaforo: 'vermelho' } }} />);
    expect(screen.getByText('3 itens hoje, 1 a mais que o dia anterior.')).toBeTruthy();
    expect(screen.getByText(/sprint anterior: sem dado/)).toBeTruthy();
    expect(screen.getByText('Meta 1 itens · dono: Ana · fora da meta')).toBeTruthy();
  });
});
