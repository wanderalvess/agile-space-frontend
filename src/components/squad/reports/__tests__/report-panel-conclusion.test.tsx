import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../charts', () => ({
  BurndownChart: () => null, BurnupChart: () => null, ControlScatterChart: () => null, CumulativeFlowChart: () => null,
  ScopeProgressChart: () => null, SprintBarsChart: () => null, VelocityChart: () => null,
}));

const velocity = vi.fn();
const controlChart = vi.fn();
vi.mock('../../../../app/squad/jira-reports-api', () => ({
  jiraReportsApi: { velocity: (...a: unknown[]) => velocity(...a), controlChart: (...a: unknown[]) => controlChart(...a) },
}));

import { ReportPanel } from '../ReportPanel';

const ctx = { squadId: 'S-conclusao', sprintId: 1, epicKey: null, versionId: null, days: 90 };

beforeEach(() => {
  velocity.mockReset();
  controlChart.mockReset();
});

describe('painel de relatório: conclusão e "quando usar"', () => {
  it('escreve a conclusão da velocidade e o Say/Do com os números do servidor', async () => {
    velocity.mockResolvedValue({
      unit: 'number', statisticName: 'Pontos', averageCompleted: 28,
      sprints: [
        { id: 1, name: 'S1', state: 'CLOSED', estimated: 30, completed: 30 },
        { id: 2, name: 'S2', state: 'CLOSED', estimated: 30, completed: 30 },
        { id: 3, name: 'S3', state: 'CLOSED', estimated: 30, completed: 30 },
        { id: 4, name: 'S4', state: 'CLOSED', estimated: 30, completed: 26.4 },
      ],
    });
    render(<ReportPanel id="velocity" ctx={ctx} showWhenToUse />);
    const line = await screen.findByTestId('report-conclusion');
    expect(line.textContent).toContain('Velocidade caiu 12% contra as 3 sprints anteriores.');
    expect(line.textContent).toContain('O time conclui em média 97% do que compromete.');
    expect(screen.getByText(/Quando usar: no planejamento/)).toBeTruthy();
  });

  it('sem base diz "Sem dado" e o "quando usar" some por padrão (Resumo enxuto)', async () => {
    velocity.mockResolvedValue({
      unit: 'number', statisticName: 'Pontos', averageCompleted: 0,
      sprints: [{ id: 1, name: 'S1', state: 'CLOSED', estimated: 30, completed: 30 }],
    });
    render(<ReportPanel id="velocity" ctx={{ ...ctx, squadId: 'S-semdado' }} />);
    await waitFor(() => expect(screen.getByTestId('report-conclusion').textContent).toMatch(/Sem dado:/));
    expect(screen.queryByText(/Quando usar/)).toBeNull();
  });

  it('showConclusion={false} esconde a frase', async () => {
    controlChart.mockResolvedValue({
      columns: [], windowDays: 90, averageDays: 3, medianDays: 3,
      points: [1, 2, 3, 4].map((c, i) => ({ key: `K-${i}`, summary: '', doneAt: i, cycleDays: c })),
    });
    render(<ReportPanel id="control-chart" ctx={{ ...ctx, squadId: 'S-oculto' }} showConclusion={false} />);
    await screen.findByText('Itens concluídos');
    expect(screen.queryByTestId('report-conclusion')).toBeNull();
  });
});
