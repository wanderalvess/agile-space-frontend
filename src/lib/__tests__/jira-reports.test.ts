import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SUMMARY_PANELS, REPORT_PANELS, arrangePanels, defaultEpicKey, defaultSprintId, defaultVersionId, formatValue, resolveSummaryPanels,
  comparisonRows, progressByItems, scopeUsesIssueCount, toDisplay, velocityEmptyText, type ScopeReport, type SprintComparison, type SprintProgress,
} from '@/lib/jira-reports';

describe('jira-reports', () => {
  it('arruma a grade sem buraco: meia largura aos pares, o que sobra ocupa a linha, os largos fecham o grupo', () => {
    const by = (scope: string) => arrangePanels(REPORT_PANELS.filter((p) => p.scope === scope)).map((x) => [x.def.id, x.full]);
    // quadro: Velocidade e Gráfico de controle lado a lado, depois o Fluxo cumulativo e a Comparação de sprints largos
    expect(by('board')).toEqual([['velocity', false], ['control-chart', false], ['cumulative-flow', true], ['sprint-comparison', true]]);
    // sprint: Burndown e Burnup lado a lado, depois o Relatório de sprint largo
    expect(by('sprint')).toEqual([['burndown', false], ['burnup', false], ['sprint-report', true]]);
    // um painel de meia largura sozinho ocupa a linha toda
    expect(arrangePanels([REPORT_PANELS[0]]).map((x) => x.full)).toEqual([true]);
  });

  it('quem nunca escolheu vê os painéis padrão', () => {
    expect(resolveSummaryPanels(null)).toEqual([...DEFAULT_SUMMARY_PANELS]);
    expect(resolveSummaryPanels('burndown')).toEqual([...DEFAULT_SUMMARY_PANELS]);
  });

  it('a escolha guardada é limpa: sem id desconhecido, sem repetição, na ordem do catálogo', () => {
    expect(resolveSummaryPanels(['velocity', 'nao-existe', 'burndown', 'velocity', 7])).toEqual(['burndown', 'velocity']);
  });

  it('lista vazia é uma escolha válida (nenhum painel)', () => {
    expect(resolveSummaryPanels([])).toEqual([]);
  });

  it('o catálogo cobre os onze relatórios ágeis do Jira, sem id repetido', () => {
    expect(REPORT_PANELS).toHaveLength(11);
    expect(new Set(REPORT_PANELS.map((p) => p.id)).size).toBe(11);
  });

  it('quadro por tempo mostra horas; por pontos mostra o número', () => {
    expect(formatValue(5400, 'seconds')).toBe('1,5h');
    expect(formatValue(8, 'number')).toBe('8');
    expect(formatValue(null, 'seconds')).toBe('sem estimativa');
    expect(toDisplay(9000, 'seconds')).toBe(2.5);
  });

  it('abre na sprint ativa, no primeiro épico aberto e na primeira versão não lançada', () => {
    expect(defaultSprintId([{ id: 3, name: 'c', state: 'CLOSED' }, { id: 2, name: 'b', state: 'ACTIVE' }])).toBe(2);
    expect(defaultSprintId([{ id: 3, name: 'c', state: 'CLOSED' }])).toBe(3);
    expect(defaultSprintId([])).toBeNull();
    expect(defaultEpicKey([{ key: 'A-1', name: 'a', done: true }, { key: 'A-2', name: 'b', done: false }])).toBe('A-2');
    expect(defaultVersionId([{ id: 1, name: '1.0', released: true }, { id: 2, name: '2.0', released: false }])).toBe(2);
  });

  it('escopo sem estimativa passa a contar itens', () => {
    const base = { name: 'x', unit: 'seconds', statisticName: '', now: 0, points: [], sprints: [] } as unknown as ScopeReport;
    const totals = { issues: 4, issuesDone: 1, issuesUnestimated: 4, scope: 0, completed: 0, remaining: 0 };
    expect(scopeUsesIssueCount({ ...base, totals })).toBe(true);
    expect(scopeUsesIssueCount({ ...base, totals: { ...totals, scope: 3600 } })).toBe(false);
  });
});

describe('velocityEmptyText', () => {
  const base = { unit: 'seconds' as const, statisticName: 'x', averageCompleted: 0 };

  it('sem sprint encerrada no quadro, diz isso', () => {
    expect(velocityEmptyText({ ...base, sprints: [], reason: 'sem-encerradas' })).toBe('Ainda não há sprint encerrada neste quadro.');
    expect(velocityEmptyText({ ...base, sprints: [] })).toBe('Ainda não há sprint encerrada neste quadro.');
  });

  it('quando o quadro tem sprints encerradas mas o Jira não devolveu a velocidade, não diz que não há sprint', () => {
    const text = velocityEmptyText({ ...base, sprints: [], reason: 'jira-sem-velocidade' });
    expect(text).toContain('O Jira não devolveu a velocidade deste quadro');
    expect(text).not.toContain('Ainda não há sprint encerrada');
  });

  it('com sprints no gráfico não há texto de vazio', () => {
    expect(velocityEmptyText({ ...base, sprints: [{ id: 1, name: 'S1', state: 'CLOSED', estimated: 1, completed: 1 }] })).toBeNull();
  });
});

describe('progressByItems', () => {
  const base: SprintProgress = {
    sprintId: 1, unit: 'seconds', statisticName: 'Estimativa de Tempo Restante', timeTracking: true, startTime: 0, endTime: 10, completeTime: null, now: 5,
    points: [
      { t: 0, remaining: 158400, completed: 0, scope: 158400, issues: 19, issuesDone: 4, issuesUnestimated: 13 },
      { t: 5, remaining: 158400, completed: 18000, scope: 176400, issues: 19, issuesDone: 7, issuesUnestimated: 13 },
    ],
    guideline: [{ t: 0, value: 158400 }, { t: 10, value: 0 }],
    nonWorking: [],
  };

  it('conta o restante em itens (itens menos concluídos) e escala a linha ideal para o total do início', () => {
    const d = progressByItems(base);
    expect(d.unit).toBe('number');
    expect(d.points.map((p) => p.remaining)).toEqual([15, 12]);
    expect(d.points[1].completed).toBe(7);
    expect(d.points[1].scope).toBe(19);
    expect(d.guideline).toEqual([{ t: 0, value: 15 }, { t: 10, value: 0 }]);
  });

  it('sem linha ideal do Jira não inventa uma', () => {
    expect(progressByItems({ ...base, guideline: [] }).guideline).toEqual([]);
  });
});

describe('comparação de sprints', () => {
  const sp = (over: object) => ({ id: 1, name: 'S1', unit: 'seconds', committed: 360000, added: 36000, removed: 0, completed: 288000, carried: 72000, completionPct: 80, itemsCommitted: 10, itemsAdded: 2, itemsRemoved: 0, itemsDone: 8, itemsCarried: 2, bugsDone: 1, itemsUnestimated: 0, ...over });
  const d = { unit: 'seconds', sprints: [sp({}), sp({ id: 2, name: 'S2', completionPct: 60 })] } as SprintComparison;

  it('converte para horas ou fica em itens, conforme a escolha', () => {
    expect(comparisonRows(d, 'estimate')[0]).toEqual({ name: 'S1', combinado: 100, entrou: 10, concluido: 80, ficou: 20 });
    expect(comparisonRows(d, 'items')[0]).toEqual({ name: 'S1', combinado: 10, entrou: 2, concluido: 8, ficou: 2 });
  });
});
