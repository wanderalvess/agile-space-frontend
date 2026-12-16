import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../charts', () => ({
  BurndownChart: () => null, BurnupChart: () => null, ControlScatterChart: () => null, CumulativeFlowChart: () => null,
  ScopeProgressChart: () => null, SprintBarsChart: () => null, SprintComparisonChart: () => null, VelocityChart: () => null,
}));

const velocity = vi.fn();
const controlChart = vi.fn();
const sprintProgress = vi.fn();
const sprintComparison = vi.fn();
vi.mock('../../../../app/squad/jira-reports-api', () => ({
  jiraReportsApi: { velocity: (...a: unknown[]) => velocity(...a), controlChart: (...a: unknown[]) => controlChart(...a), sprintProgress: (...a: unknown[]) => sprintProgress(...a), sprintComparison: (...a: unknown[]) => sprintComparison(...a) },
}));

import { ReportPanel } from '../ReportPanel';

const ctx = { squadId: 'S-conclusao', sprintId: 1, epicKey: null, versionId: null, days: 90 };

beforeEach(() => {
  velocity.mockReset();
  controlChart.mockReset();
  sprintProgress.mockReset();
  sprintComparison.mockReset();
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

describe('burndown: o usuário escolhe o que ver', () => {
  const progress = {
    sprintId: 1, unit: 'seconds', statisticName: 'Estimativa de Tempo Restante', timeTracking: true,
    startTime: Date.UTC(2026, 11, 14), endTime: Date.UTC(2026, 11, 31), completeTime: null, now: Date.UTC(2026, 11, 16),
    points: [
      { t: Date.UTC(2026, 11, 14), remaining: 158400, completed: 0, scope: 158400, issues: 19, issuesDone: 4, issuesUnestimated: 13 },
      { t: Date.UTC(2026, 11, 16), remaining: 158400, completed: 18000, scope: 176400, issues: 19, issuesDone: 7, issuesUnestimated: 13 },
    ],
    guideline: [{ t: Date.UTC(2026, 11, 14), value: 158400 }, { t: Date.UTC(2026, 11, 31), value: 0 }],
    nonWorking: [],
  };

  it('começa em horas e avisa quantos itens estão sem estimativa; trocar para Itens conta itens', async () => {
    sprintProgress.mockResolvedValue(progress);
    render(<ReportPanel id='burndown' ctx={{ ...ctx, squadId: 'S-burndown' }} />);
    expect(await screen.findByText('Restante agora')).toBeTruthy();
    expect(screen.getAllByText('44h').length).toBe(2);
    expect(screen.getByText('13 de 19')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Itens' }));
    expect(screen.getByText('Itens restantes agora')).toBeTruthy();
    expect(screen.getByText('12 de 19')).toBeTruthy();
    expect(screen.queryByText('Itens sem estimativa')).toBeNull();
    expect(screen.getByRole('button', { name: 'Itens' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('comparação de sprints', () => {
  const item = (id: number, name: string, pct: number | null) => ({
    id, name, unit: 'seconds', endDate: '2026-12-11T12:00:00.000Z', committed: 360000, added: 36000, removed: 0, completed: 288000, carried: 72000,
    completionPct: pct, itemsCommitted: 10, itemsAdded: 2, itemsRemoved: 0, itemsDone: 8, itemsCarried: 2, bugsDone: 1, itemsUnestimated: 0,
  });

  it('escreve a conclusão e mostra as sprints em tabela, em horas', async () => {
    sprintComparison.mockResolvedValue({ unit: 'seconds', sprints: [item(1, 'S1', 90), item(2, 'S2', 70)] });
    render(<ReportPanel id='sprint-comparison' ctx={{ ...ctx, squadId: 'S-cmp-1' }} />);
    const line = await screen.findByTestId('report-conclusion');
    expect(line.textContent).toContain('S2 concluiu 70% do que combinou');
    expect(screen.getByRole('columnheader', { name: 'Combinado' })).toBeTruthy();
    expect(screen.getAllByText('100h').length).toBe(2);
    expect(screen.getAllByText('8/12').length).toBe(2);
    expect(screen.getByRole('button', { name: 'Itens' })).toBeTruthy();
  });

  it('214% com itens sem estimativa: conclusão sem elogio, aviso na linha, coluna e link para a pergunta', async () => {
    sprintComparison.mockResolvedValue({
      unit: 'seconds',
      sprints: [item(1, 'S1', 90), item(2, 'S2', 80), { ...item(3, 'S3', 214), itemsCommitted: 19, itemsAdded: 0, itemsDone: 7, itemsUnestimated: 13 }],
    });
    render(<ReportPanel id='sprint-comparison' ctx={{ ...ctx, squadId: 'S-cmp-4' }} />);
    const line = await screen.findByTestId('report-conclusion');
    expect(line.textContent).toMatch(/^Sem dado confiável: S3 aparece com 214% concluído/);
    expect(line.textContent).not.toMatch(/acima da média|abaixo da média/);
    expect(screen.getByRole('columnheader', { name: 'Sem estimativa' })).toBeTruthy();
    expect(screen.getByText(/13 itens sem estimativa: horas subestimam a sprint/)).toBeTruthy();
    expect(screen.getByText('não confiável')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Ver itens sem estimativa' });
    expect(link.getAttribute('href')).toBe('/squad/metricas?pergunta=discrepancias&tipo=SEM_ESTIMATIVA');
  });

  it('sem item sem estimativa não mostra o link nem avisos', async () => {
    sprintComparison.mockResolvedValue({ unit: 'seconds', sprints: [item(1, 'S1', 90), item(2, 'S2', 90)] });
    render(<ReportPanel id='sprint-comparison' ctx={{ ...ctx, squadId: 'S-cmp-5' }} />);
    await screen.findByTestId('report-conclusion');
    expect(screen.queryByRole('link', { name: 'Ver itens sem estimativa' })).toBeNull();
    expect(screen.queryByText(/Atenção:/)).toBeNull();
  });

  it('data de fim em texto do Jira (nao ISO) nao derruba a tabela', async () => {
    sprintComparison.mockResolvedValue({ unit: 'seconds', sprints: [{ ...item(1, 'S1', 90), endDate: '11/dez/26 9:00 AM' }, item(2, 'S2', 70)] });
    render(<ReportPanel id='sprint-comparison' ctx={{ ...ctx, squadId: 'S-cmp-3' }} />);
    expect(await screen.findByText('S1')).toBeTruthy();
  });

  it('sem sprint encerrada diz o motivo em vez de uma tabela vazia', async () => {
    sprintComparison.mockResolvedValue({ unit: 'number', sprints: [] });
    render(<ReportPanel id='sprint-comparison' ctx={{ ...ctx, squadId: 'S-cmp-2' }} />);
    expect(await screen.findByText(/Ainda não há sprint encerrada/)).toBeTruthy();
  });
});
