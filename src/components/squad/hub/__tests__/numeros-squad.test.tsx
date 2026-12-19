import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PastSprintBanner, pastSprintText } from '../PastSprintBanner';
import { staleDiscrepancies, totalDiscrepancies, type DiscrepancyItem } from '@/lib/discrepancias';

const item = (chave: string, tipo: string): DiscrepancyItem => ({
  chave, tipo, titulo: chave, status: 'Em andamento', responsavelId: null, responsavelNome: null, detalhe: '',
  diasParado: null, estimativaHoras: null, lancadoHoras: null, jaNotificadoEm: null,
});

describe('itens fora do normal contados uma vez', () => {
  const report = {
    resumo: [
      { tipo: 'SEM_ESTIMATIVA', titulo: 'Sem estimativa', quantidade: 2, descricao: '' },
      { tipo: 'PARADO_ALEM_DO_NORMAL', titulo: 'Parado', quantidade: 2, descricao: '' },
    ],
    itens: [item('A-1', 'SEM_ESTIMATIVA'), item('A-1', 'PARADO_ALEM_DO_NORMAL'), item('A-2', 'SEM_ESTIMATIVA'), item('A-3', 'PARADO_ALEM_DO_NORMAL')],
  };

  it('um item parado e sem estimativa conta 1, não 2', () => {
    expect(totalDiscrepancies(report)).toBe(3);
  });

  it('sem a lista de itens, soma o resumo (servidor antigo)', () => {
    expect(totalDiscrepancies({ resumo: report.resumo })).toBe(4);
    expect(totalDiscrepancies(null)).toBe(0);
  });

  it('parados pela regra do servidor, sem repetir; sem relatório, null', () => {
    expect(staleDiscrepancies(report)).toBe(2);
    expect(staleDiscrepancies(null)).toBeNull();
  });
});

describe('sprint encerrada escolhida: a faixa aparece em todas as abas', () => {
  it('cada aba diz o que a escolha muda ali', () => {
    expect(pastSprintText('quadro', 'Sprint 40')).toMatch(/Quadro mostra sempre a sprint atual/);
    expect(pastSprintText('metricas', 'Sprint 40')).toMatch(/ritmo do time mostram a Sprint 40/);
    expect(pastSprintText('resumo', 'Sprint 40')).toMatch(/valem só para a sprint atual/);
    expect(pastSprintText('quadro', 'Sprint 40')).toMatch(/As outras abas estão na Sprint 40\./);
    expect(pastSprintText('cronograma', ' ')).toBe('Você está vendo uma sprint encerrada.');
  });

  it('"Voltar à sprint atual" chama a troca', () => {
    const onBack = vi.fn();
    render(<PastSprintBanner tab="metricas" sprintName="Sprint 40" onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à sprint atual' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
