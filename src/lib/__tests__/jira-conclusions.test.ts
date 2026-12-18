import { describe, expect, it } from 'vitest';
import {
  burndownConclusion, burndownPace, burnupConclusion, comparisonConclusion, comparisonRowWarning, controlConclusion, flowConclusion, sayDoRate, sayDoText,
  scopeBurndownConclusion, scopeReportConclusion, sprintReportConclusion, velocityConclusion, workingMs,
} from '../jira-conclusions';
import type { ControlChart, CumulativeFlow, ScopeReport, SeriesPoint, SprintProgress, SprintReport, Velocity } from '../jira-reports';

const DAY = 24 * 3600 * 1000;
const H = 3600;

const pt = (t: number, remaining: number, completed: number, scope: number): SeriesPoint => ({
  t, remaining, completed, scope, issues: 0, issuesDone: 0, issuesUnestimated: 0,
});

/** Sprint de 10 dias corridos, sem folga, vista no dia `day`. Escopo de 100h; `done` horas concluídas. */
function sprint(day: number, done: number, extra: Partial<SprintProgress> = {}): SprintProgress {
  const start = 0;
  const end = 10 * DAY;
  return {
    sprintId: 1, unit: 'seconds', statisticName: 'Horas', timeTracking: false,
    startTime: start, endTime: end, completeTime: null, now: day * DAY,
    points: [pt(0, 100 * H, 0, 100 * H), pt(day * DAY, (100 - done) * H, done * H, 100 * H)],
    guideline: [], nonWorking: [], ...extra,
  };
}

describe('burndown', () => {
  it('desconta fins de semana do tempo útil', () => {
    expect(workingMs(0, 10 * DAY, [{ start: 2 * DAY, end: 4 * DAY }])).toBe(8 * DAY);
    expect(workingMs(5, 1, [])).toBe(0);
  });

  it('fecha depois do fim quando o ritmo é menor que o necessário', () => {
    // dia 5: 20h feitas (4h/dia), restam 80h e 5 dias: levaria 20 dias, 15 depois do fim.
    const c = burndownConclusion(sprint(5, 20));
    expect(c.text).toBe('Restam 80h e o ritmo atual fecha 15 dias depois do fim.');
    expect(c.tone).toBe('bad');
  });

  it('fecha no prazo e antes do fim, com redação diferente', () => {
    expect(burndownConclusion(sprint(5, 50)).text).toBe('Restam 50h e o ritmo atual fecha dentro do prazo.');
    expect(burndownConclusion(sprint(5, 80)).text).toBe('Restam 20h e o ritmo atual fecha 4 dias antes do fim.');
  });

  it('um dia depois do fim usa o singular', () => {
    // dia 5, 45h feitas (9h/dia): restam 55h => 6,1 dias, ~1 dia depois.
    expect(burndownConclusion(sprint(5, 45)).text).toBe('Restam 55h e o ritmo atual fecha 1 dia depois do fim.');
  });

  it('sem nada concluído diz o ritmo necessário, não um falso zero de projeção', () => {
    const c = burndownConclusion(sprint(5, 0));
    expect(c.text).toBe('Restam 100h e nada foi concluído até agora: para fechar é preciso 20h/dia.');
    expect(c.tone).toBe('bad');
  });

  it('sprint sem estimativa, futura ou com menos de meio dia útil é "Sem dado"', () => {
    const empty = sprint(5, 0);
    empty.points = [pt(0, 0, 0, 0), pt(5 * DAY, 0, 0, 0)];
    expect(burndownConclusion(empty).noData).toBe(true);
    expect(burndownConclusion(sprint(-1, 0)).text).toBe('Sem dado: a sprint ainda não começou.');
    expect(burndownConclusion(sprint(0.2, 5)).noData).toBe(true);
    expect(burndownConclusion({ ...sprint(5, 0), points: [] }).noData).toBe(true);
  });

  it('sprint encerrada resume o que sobrou; tudo concluído é bom', () => {
    expect(burndownConclusion(sprint(11, 90)).text).toBe('A sprint fechou com 10h sem concluir, de 100h no início.');
    expect(burndownConclusion(sprint(11, 100)).text).toBe('A sprint fechou sem trabalho restante.');
    expect(burndownConclusion(sprint(5, 100)).text).toBe('Todo o trabalho da sprint foi concluído antes do fim.');
  });

  it('o ritmo para fechar e o de hoje saem do mesmo cálculo', () => {
    const pace = burndownPace(sprint(5, 20))!;
    expect(pace.required).toBeCloseTo(16 * H);
    expect(pace.current).toBeCloseTo(4 * H);
    expect(pace.projectedDays).toBeCloseTo(20);
    expect(burndownPace(sprint(11, 20))).toBeNull();
  });
});

describe('burnup', () => {
  it('compara o concluído com o escopo e avisa quando o escopo cresce muito', () => {
    const d = sprint(5, 40);
    d.points = [pt(0, 100 * H, 0, 100 * H), pt(5 * DAY, 80 * H, 40 * H, 120 * H)];
    const c = burnupConclusion(d);
    expect(c.text).toBe('Concluído: 40h de 120h (33%), e o escopo cresceu 20h desde o início.');
    expect(c.tone).toBe('warn');
  });

  it('escopo estável e sem estimativa', () => {
    expect(burnupConclusion(sprint(5, 50)).text).toBe('Concluído: 50h de 100h (50%), com o escopo estável desde o início.');
    const d = sprint(5, 0);
    d.points = [pt(0, 0, 0, 0)];
    expect(burnupConclusion(d).noData).toBe(true);
  });
});

const vel = (rows: [number, string, number, number][]): Velocity => ({
  unit: 'number', statisticName: 'Pontos', averageCompleted: 0,
  sprints: rows.map(([id, state, estimated, completed]) => ({ id, name: `S${id}`, state, estimated, completed })),
});

describe('velocidade e Say/Do', () => {
  it('compara a última sprint encerrada com as 3 anteriores', () => {
    const c = velocityConclusion(vel([[1, 'CLOSED', 30, 30], [2, 'CLOSED', 30, 30], [3, 'CLOSED', 30, 30], [4, 'CLOSED', 30, 26.4]]));
    expect(c.text).toBe('Velocidade caiu 12% contra as 3 sprints anteriores.');
    expect(c.tone).toBe('warn');
  });

  it('sobe, cai forte e fica estável com redações diferentes', () => {
    expect(velocityConclusion(vel([[1, 'CLOSED', 20, 20], [2, 'CLOSED', 20, 30]])).text).toBe('Velocidade subiu 50% contra a sprint anterior.');
    const bad = velocityConclusion(vel([[1, 'CLOSED', 20, 20], [2, 'CLOSED', 20, 10]]));
    expect(bad.tone).toBe('bad');
    expect(velocityConclusion(vel([[1, 'CLOSED', 20, 20], [2, 'CLOSED', 20, 20.5]])).text).toBe('Velocidade estável: 20,5, em linha com a sprint anterior.');
  });

  it('a sprint ativa não entra na comparação (janela fechada em hoje)', () => {
    const c = velocityConclusion(vel([[1, 'CLOSED', 20, 20], [2, 'CLOSED', 20, 10], [3, 'ACTIVE', 20, 2]]));
    expect(c.text).toBe('Velocidade caiu 50% contra a sprint anterior.');
  });

  it('sem sprints encerradas suficientes ou sem base é "Sem dado"', () => {
    expect(velocityConclusion(vel([[1, 'CLOSED', 20, 20]])).noData).toBe(true);
    expect(velocityConclusion(vel([[1, 'ACTIVE', 20, 2]])).noData).toBe(true);
    expect(velocityConclusion(vel([[1, 'CLOSED', 20, 0], [2, 'CLOSED', 20, 5]])).noData).toBe(true);
  });

  it('Say/Do soma só sprints encerradas com compromisso', () => {
    const v = vel([[1, 'CLOSED', 10, 8], [2, 'CLOSED', 10, 7], [3, 'ACTIVE', 10, 1]]);
    expect(sayDoRate(v)).toBeCloseTo(0.75);
    expect(sayDoText(v)).toBe('O time conclui em média 75% do que compromete.');
    expect(sayDoRate(vel([[1, 'CLOSED', 0, 3]]))).toBeNull();
    expect(sayDoText(vel([]))).toBeNull();
  });
});

describe('fluxo cumulativo', () => {
  const flow = (first: number[], last: number[], cols = ['A fazer', 'Em andamento', 'Em revisão', 'Concluído']): CumulativeFlow => ({
    columns: cols, windowDays: 30,
    days: [{ date: '2026-11-01', t: 0, counts: first }, { date: '2026-12-01', t: 1, counts: last }],
  });

  it('aponta a coluna do meio que mais acumulou', () => {
    const c = flowConclusion(flow([5, 2, 1, 10], [6, 3, 8, 20]));
    expect(c.text).toBe('A coluna "Em revisão" acumulou 7 itens em 30 dias (de 1 para 8): é onde o trabalho mais trava.');
    expect(c.tone).toBe('bad');
  });

  it('sem acúmulo diz que não há gargalo; poucos dados ou colunas é "Sem dado"', () => {
    expect(flowConclusion(flow([5, 2, 2, 10], [6, 2, 3, 20])).text).toContain('sem gargalo evidente');
    expect(flowConclusion(flow([1, 1], [2, 2], ['A', 'B'])).noData).toBe(true);
    expect(flowConclusion({ columns: ['A', 'B', 'C'], windowDays: 30, days: [] }).noData).toBe(true);
  });
});

describe('tempo de ciclo', () => {
  const chart = (cycles: number[], doneAt?: number[]): ControlChart => ({
    columns: [], windowDays: 90, averageDays: 0, medianDays: 0,
    points: cycles.map((c, i) => ({ key: `K-${i}`, summary: '', doneAt: doneAt?.[i] ?? i, cycleDays: c })),
  });

  it('diz mediana e percentil 85', () => {
    const c = controlConclusion(chart([1, 2, 3, 4, 10]));
    expect(c.text).toBe('Metade dos itens leva até 3 dias e 85% fecham em até 10 dias.');
  });

  it('avisa quando o tempo recente subiu ou caiu', () => {
    expect(controlConclusion(chart([2, 2, 2, 5, 5, 5])).text).toContain('o tempo recente subiu 150%');
    expect(controlConclusion(chart([5, 5, 5, 2, 2, 2])).text).toContain('o tempo recente caiu 60%');
  });

  it('com menos de 3 itens é "Sem dado"', () => {
    expect(controlConclusion(chart([])).text).toContain('Sem dado: nenhum item foi concluído');
    expect(controlConclusion(chart([3, 4])).noData).toBe(true);
  });
});

describe('relatório de sprint', () => {
  const report = (done: number, open: number, removed: number, added: number): SprintReport => ({
    sprint: {}, unit: 'number', issues: [], addedDuringSprint: added,
    groups: {
      completed: { count: done, estimate: 0 }, notCompleted: { count: open, estimate: 0 },
      removed: { count: removed, estimate: 0 }, completedElsewhere: { count: 0, estimate: 0 },
    },
  });

  it('resume concluídos, entradas e saídas', () => {
    expect(sprintReportConclusion(report(12, 6, 1, 3)).text).toBe('Concluídos 12 de 18 itens (67%); 3 entraram depois do início; 1 saíram da sprint.');
    expect(sprintReportConclusion(report(9, 1, 0, 0)).text).toBe('Concluídos 9 de 10 itens (90%).');
  });

  it('sem itens é "Sem dado"', () => {
    expect(sprintReportConclusion(report(0, 0, 2, 0)).noData).toBe(true);
  });
});

describe('épico e versão', () => {
  const scope = (over: Partial<ScopeReport['totals']> = {}, sprints: ScopeReport['sprints'] = []): ScopeReport & { releaseDate?: number } => ({
    name: 'E', unit: 'number', statisticName: 'Pontos', now: 10 * DAY, points: [], sprints,
    totals: { issues: 10, issuesDone: 4, issuesUnestimated: 0, scope: 40, completed: 16, remaining: 24, ...over },
  });
  const sp = (id: number, state: string, completed: number, issuesDone = 0) => ({
    id, name: `S${id}`, state, remainingStart: 0, completed, scopeChange: 0, remainingEnd: 0, issuesOpenStart: 0, issuesDone, issuesAdded: 0,
  });

  it('percentual concluído e prazo da versão', () => {
    expect(scopeReportConclusion(scope(), 'épico').text).toBe('40% do épico concluído (16 de 40).');
    expect(scopeReportConclusion({ ...scope(), releaseDate: 15 * DAY }, 'versão').text).toBe('40% do versão concluído (16 de 40); faltam 5 dias para a data de lançamento.');
    const late = scopeReportConclusion({ ...scope(), releaseDate: 8 * DAY }, 'versão');
    expect(late.text).toContain('a data de lançamento passou há 2 dias');
    expect(late.tone).toBe('bad');
  });

  it('sem estimativa conta itens', () => {
    expect(scopeReportConclusion(scope({ scope: 0, completed: 0, remaining: 0 }), 'épico').text).toBe('40% do épico concluído (4 itens de 10 itens).');
  });

  it('sem itens é "Sem dado"', () => {
    expect(scopeReportConclusion(scope({ issues: 0 }), 'épico').noData).toBe(true);
    expect(scopeBurndownConclusion(scope({ issues: 0 }), 'épico').noData).toBe(true);
  });

  it('projeta as sprints que faltam pelo ritmo das últimas 3 encerradas', () => {
    const c = scopeBurndownConclusion(scope({}, [sp(1, 'CLOSED', 100), sp(2, 'CLOSED', 4), sp(3, 'CLOSED', 8), sp(4, 'CLOSED', 6), sp(5, 'ACTIVE', 0)]), 'épico');
    expect(c.text).toBe('Restam 24 e, no ritmo das últimas 3 sprints, faltam cerca de 4 sprints.');
  });

  it('sem ritmo para projetar é "Sem dado"; escopo zerado é bom', () => {
    expect(scopeBurndownConclusion(scope({}, []), 'versão').noData).toBe(true);
    expect(scopeBurndownConclusion(scope({}, [sp(1, 'CLOSED', 0)]), 'versão').noData).toBe(true);
    expect(scopeBurndownConclusion(scope({ remaining: 0, scope: 40, completed: 40 }), 'versão').tone).toBe('good');
  });
});

describe('comparisonConclusion', () => {
  const item = (name: string, pct: number | null) => ({ id: 1, name, unit: 'seconds', committed: 1, added: 0, removed: 0, completed: 1, carried: 0, completionPct: pct, itemsCommitted: 1, itemsAdded: 0, itemsRemoved: 0, itemsDone: 1, itemsCarried: 0, bugsDone: 0, itemsUnestimated: 0 });

  it('compara a última com a média das anteriores e avisa a queda', () => {
    const c = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 90), item('S2', 80), item('S3', 50)] });
    expect(c.text).toContain('S3 concluiu 50% do que combinou');
    expect(c.text).toContain('35 pontos abaixo da média das 2 anteriores (85%)');
    expect(c.tone).toBe('bad');
  });

  it('% acima de 100 ou mais da metade dos itens sem estimativa não vira elogio: Sem dado confiável', () => {
    const over = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 90), item('S2', 80), item('S3', 214)] });
    expect(over.noData).toBe(true);
    expect(over.tone).toBe('neutral');
    expect(over.text).toMatch(/^Sem dado confiável: S3 aparece com 214% concluído/);

    const half = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 90), item('S2', 80), { ...item('S3', 95), itemsCommitted: 10, itemsAdded: 0, itemsUnestimated: 6 }] });
    expect(half.noData).toBe(true);
    expect(half.text).toMatch(/^Sem dado confiável: S3 tem 6 de 10 itens sem estimativa/);
  });

  it('sprint anterior enganosa sai da base; sem base suficiente diz Sem dado confiável', () => {
    const ok = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 90), item('S0', 300), item('S2', 90), item('S3', 90)] });
    expect(ok.noData).toBeFalsy();
    expect(ok.text).toContain('na média das 2 anteriores (90%)');
    const none = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 300), item('S2', 90)] });
    expect(none.text).toMatch(/^Sem dado confiável:/);
  });

  it('o aviso da linha cita os itens sem estimativa ou a divergência entre horas e itens', () => {
    expect(comparisonRowWarning({ ...item('S1', 90), itemsUnestimated: 13 })).toBe('13 itens sem estimativa: horas subestimam a sprint');
    expect(comparisonRowWarning({ ...item('S1', 90), itemsUnestimated: 1 })).toBe('1 item sem estimativa: horas subestimam a sprint');
    expect(comparisonRowWarning({ ...item('S1', 214), itemsCommitted: 12, itemsDone: 3 })).toMatch(/as horas dizem 214% e os itens dizem 25%/);
    expect(comparisonRowWarning(item('S1', 70))).toBeNull();
  });

  it('com menos de duas sprints estimadas diz Sem dado', () => {
    const c = comparisonConclusion({ unit: 'seconds', sprints: [item('S1', 90), item('S2', null)] });
    expect(c.noData).toBe(true);
    expect(c.text).toMatch(/^Sem dado:/);
  });
});

describe('tempo de ciclo em horas quando é menos de um dia', () => {
  it('formata dias e horas', async () => {
    const { formatDays } = await import('../jira-conclusions');
    expect(formatDays(0.02)).toBe('menos de 1 h');
    expect(formatDays(0.25)).toBe('6 h');
    expect(formatDays(1)).toBe('1 dia');
    expect(formatDays(6.24)).toBe('6,2 dias');
  });
});
