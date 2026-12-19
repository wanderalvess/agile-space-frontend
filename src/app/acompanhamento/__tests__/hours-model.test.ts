import { describe, expect, it } from 'vitest';
import type { DayMark, PersonHours, SprintProgress, SprintWork, SquadHours, Trend } from '../api';
import { cellLabel, dayLabel, deliveredText, formatHours, habitText, markText, oneOnOneSummary, openText, progressLines, riskText, statusNote, summarize, trendLines, typeMixText, zeroOnLastDay } from '../hours-model';

const person = (name: string, hours: Array<number | null>, extra: Partial<PersonHours> = {}): PersonHours => ({
  accountId: name.toLowerCase(),
  name,
  capacityHoursPerDay: null,
  hours,
  total: hours.reduce<number>((a, h) => a + (h ?? 0), 0),
  habit: 'DAILY',
  zeroStreak: 0,
  byType: [],
  sprint: null,
  soleOwnerOf: [],
  marks: [],
  ...extra,
});

const squad = (id: string, people: PersonHours[], extra: Partial<SquadHours> = {}): SquadHours => ({
  squadId: id,
  name: id,
  jiraProjectKey: id,
  status: 'OK',
  asOf: '2026-12-10T08:12:00-03:00',
  message: null,
  people,
  outsiders: null,
  byType: [],
  sprint: null,
  risks: [],
  trend: null,
  progress: null,
  holidays: [],
  ...extra,
});

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09'];

describe('formatação', () => {
  it('dia da semana e data em português, sem depender do fuso', () => {
    expect(dayLabel('2026-12-09')).toBe('qua 09/12');
    expect(dayLabel('2026-12-07')).toBe('seg 07/12');
    expect(dayLabel('lixo')).toBe('lixo');
  });

  it('horas: inteiro sem casa, fração com vírgula, nulo vira traço', () => {
    expect(formatHours(6)).toBe('6 h');
    expect(formatHours(1.5)).toBe('1,5 h');
    expect(formatHours(0)).toBe('0 h');
    expect(formatHours(null)).toBe('—');
  });

  it('descrição de célula diz "de 6 h" com capacidade e nunca chama não lido de 0 h', () => {
    expect(cellLabel('2026-12-09', 3, 6)).toBe('qua 09/12: 3 h de 6 h');
    expect(cellLabel('2026-12-09', 3, null)).toBe('qua 09/12: 3 h');
    expect(cellLabel('2026-12-09', 0, 6)).toBe('qua 09/12: sem lançamento');
    expect(cellLabel('2026-12-09', null, 6)).toContain('não lidas');
  });

  it('hábito descreve o padrão e a lacuna passa na frente', () => {
    expect(habitText({ habit: 'DAILY', zeroStreak: 0 })).toBe('Lança quase todo dia');
    expect(habitText({ habit: 'BATCH', zeroStreak: 0 })).toBe('Lança em poucos dias, de uma vez');
    expect(habitText({ habit: 'NONE', zeroStreak: 5 })).toBe('5 dias úteis sem lançamento');
    expect(habitText({ habit: 'IRREGULAR', zeroStreak: 1 })).toBe('Lança com intervalos');
  });
});

describe('resumo do time', () => {
  it('soma o último dia, conta 0 h e calcula a média só sobre o que foi lido', () => {
    const s = summarize(DAYS, [
      squad('A', [person('Ana', [6, 6, 6]), person('Beto', [4, 0, 0], { zeroStreak: 2 })]),
      squad('B', [person('Caio', [null, null, null], { habit: 'UNKNOWN' })], { status: 'NO_TOKEN', asOf: null }),
    ]);
    expect(s.lastDay).toBe('2026-12-09');
    expect(s.lastDayHours).toBe(6);
    expect(s.people).toBe(2); // Caio não foi lido: não conta
    expect(s.zeroLastDay).toBe(1);
    expect(s.avgPerPersonDay).toBeCloseTo((6 + 6 + 6 + 4) / 6);
    expect(s.longGap).toBe(1);
    expect(s.squadsWithProblem).toBe(1);
  });

  it('sem nenhum dado lido a média é nula (a tela mostra traço, não 0 h)', () => {
    const s = summarize(DAYS, [squad('A', [person('Ana', [null, null, null])], { status: 'ERROR', asOf: null })]);
    expect(s.avgPerPersonDay).toBeNull();
    expect(s.people).toBe(0);
  });

  it('pessoas com 0 h no último dia por squad', () => {
    expect(zeroOnLastDay(DAYS, squad('A', [person('Ana', [6, 6, 0]), person('Beto', [0, 0, 6])]))).toBe(1);
    expect(zeroOnLastDay([], squad('A', []))).toBe(0);
  });
});

describe('aviso de estado da squad', () => {
  it('OK não avisa nada', () => {
    expect(statusNote('OK', null, null)).toBeNull();
  });
  it('dado velho diz a hora do último dado e oferece tentar de novo', () => {
    const n = statusNote('STALE', 'Não consegui ler o Jira agora.', '08:12');
    expect(n?.tone).toBe('warning');
    expect(n?.retry).toBe(true);
    expect(n?.text).toContain('das 08:12');
  });
  it('sem token e sem Jira não oferecem tentar de novo', () => {
    expect(statusNote('NO_TOKEN', null, null)?.retry).toBe(false);
    expect(statusNote('NO_JIRA', null, null)?.retry).toBe(false);
  });
});

const work = { doneIssues: 3, doneEstimateHours: 8, doneLoggedHours: 9, doneOverEstimate: 1, doneWithoutEstimate: 1, openIssues: 2, openRemainingHours: 12, openWithoutEstimate: 0 };

describe('mistura de tipos', () => {
  it('lista os maiores e resume o resto', () => {
    const types = [{ type: 'Subtarefa', hours: 6 }, { type: 'Bug', hours: 2.5 }, { type: 'História', hours: 2 }, { type: 'Spike', hours: 1 }];
    expect(typeMixText(types)).toBe('Subtarefa 6 h · Bug 2,5 h · História 2 h · mais 1 tipo');
    expect(typeMixText(types, 5)).toBe('Subtarefa 6 h · Bug 2,5 h · História 2 h · Spike 1 h');
    expect(typeMixText([])).toBe('Sem lançamento no período');
  });
});

describe('sprint em palavras', () => {
  it('entregues: estimado, lançado, os que passaram e os sem estimativa', () => {
    expect(deliveredText(work)).toBe('3 tarefas entregues: estimadas em 8 h, 9 h lançadas; 1 passou do estimado; 1 sem estimativa');
  });

  it('entregues sem nenhuma estimativa não comparam horas', () => {
    expect(deliveredText({ ...work, doneIssues: 2, doneWithoutEstimate: 2, doneEstimateHours: 0, doneLoggedHours: 7, doneOverEstimate: 0 })).toBe('2 tarefas entregues, nenhuma com estimativa');
    expect(deliveredText({ ...work, doneIssues: 0 })).toBeNull();
  });

  it('em aberto: restante e as sem estimativa', () => {
    expect(openText(work)).toBe('2 tarefas em aberto, 12 h restantes');
    expect(openText({ ...work, openIssues: 1, openRemainingHours: 0, openWithoutEstimate: 1 })).toBe('1 tarefa em aberto (1 sem estimativa)');
    expect(openText({ ...work, openIssues: 0 })).toBeNull();
  });

  it('aviso de entrega usa horas quando há estimativa e tarefas quando não há', () => {
    const base = { parentKey: 'ENT-1', parentTitle: 'Cadastro', ownerAccountId: 'ana', ownerName: 'Ana', openIssues: 3, ownerSharePercent: 100 };
    expect(riskText({ ...base, remainingHours: 16 })).toBe('ENT-1 Cadastro: 16 h restantes, 100% com Ana');
    expect(riskText({ ...base, remainingHours: 0, parentTitle: null })).toBe('ENT-1: 3 tarefas abertas, 100% com Ana');
  });
});

describe('resumo para o 1:1', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09'];
  const risks = [{ parentKey: 'ENT-1', parentTitle: 'Cadastro', ownerAccountId: 'ana', ownerName: 'Ana', remainingHours: 10, openIssues: 2, ownerSharePercent: 90 }];

  it('reúne fatos e perguntas abertas, sem veredito', () => {
    const ana = person('Ana', [4, 0, 0], { zeroStreak: 2, byType: [{ type: 'Bug', hours: 4 }], sprint: work, soleOwnerOf: ['ENT-1'], capacityHoursPerDay: 6 });
    const text = oneOnOneSummary({ person: ana, days, squadName: 'Squad Um', sprintName: 'Sprint 9', risks });

    expect(text).toContain('Resumo para 1:1 — Ana (Squad Um)');
    expect(text).toContain('Período: 3 dias úteis, de seg 07/12 a qua 09/12');
    expect(text).toContain('Horas lançadas: 4 h em 1 de 3 dias (capacidade cadastrada: 6 h/dia)');
    expect(text).toContain('Hábito de lançamento: 2 dias úteis sem lançamento');
    expect(text).toContain('Onde foram as horas: Bug 4 h');
    expect(text).toContain('Sprint (Sprint 9): 3 tarefas entregues');
    expect(text).toContain('- ENT-1 Cadastro: 10 h restantes, 90% com Ana');
    expect(text).toContain('Houve ausência, folga ou outro motivo');
    expect(text).toContain('Quem poderia apoiar as entregas');
    expect(text).toContain('não produtividade');
  });

  it('sem leitura do Jira não inventa horas, e sem nada a perguntar não abre a seção de perguntas', () => {
    const none = oneOnOneSummary({ person: person('Beto', [null, null, null], { habit: 'UNKNOWN' }), days, squadName: 'S', sprintName: null, risks: [] });
    expect(none).toContain('não consegui ler do Jira');
    expect(none).not.toContain('Para conversar:');
    expect(none).not.toMatch(/^Sprint/m);
  });
});

const absence = (label = 'Férias'): DayMark => ({ kind: 'ABSENCE', label, day: '2026-12-08' });
const holiday = (label = 'Padroeira'): DayMark => ({ kind: 'HOLIDAY', label, day: '2026-12-08' });

describe('feriados e ausências do Sprint Planner', () => {
  it('texto da marca diz o tipo e o motivo quando houver', () => {
    expect(markText(holiday())).toBe('Feriado: Padroeira');
    expect(markText(absence(''))).toBe('Ausente');
    expect(habitText({ habit: 'AWAY', zeroStreak: 0 })).toBe('Ausente no período');
  });

  it('descrição da célula marcada não chama de falta de lançamento; com horas, mostra as horas', () => {
    expect(cellLabel('2026-12-09', 0, 6, absence())).toBe('qua 09/12: ausente: férias, sem expectativa de lançamento');
    expect(cellLabel('2026-12-09', 4, 6, absence())).toBe('qua 09/12: 4 h de 6 h');
  });

  it('o resumo do time e o selo do cartão não contam 0 h de dia marcado como falta', () => {
    const marks = [null, null, absence()];
    const squads = [squad('A', [person('Ana', [6, 6, 0], { marks }), person('Beto', [6, 6, 0])])];
    const s = summarize(DAYS, squads);
    expect(s.people).toBe(1); // Ana sai das contas do último dia
    expect(s.zeroLastDay).toBe(1); // só o Beto
    expect(zeroOnLastDay(DAYS, squads[0])).toBe(1);
    expect(s.avgPerPersonDay).toBeCloseTo(24 / 5);
  });

  it('o resumo do 1:1 lista os dias sem expectativa e conta só os dias esperados', () => {
    const p = person('Ana', [6, 0, 0], { marks: [null, holiday(), absence('Férias')], zeroStreak: 0 });
    const text = oneOnOneSummary({ person: p, days: DAYS, squadName: 'A', sprintName: null, risks: [] });
    expect(text).toContain('Horas lançadas: 6 h em 1 de 1 dia esperado');
    expect(text).toContain('Sem expectativa de lançamento: ter 08/12 (feriado: padroeira), qua 09/12 (ausente: férias)');
    expect(text).toContain('só são descontados quando lançados no Sprint Planner');
  });
});

const trend = (extra: Partial<Trend> = {}): Trend => ({
  currentFrom: '2026-12-03', currentTo: '2026-12-09', previousFrom: '2026-11-26', previousTo: '2026-12-02',
  currentHours: 120, previousHours: 90, currentLoggedDaysPercent: 80, previousLoggedDaysPercent: 70, ...extra,
});

describe('tendência da squad', () => {
  it('descreve a direção das horas e dos dias com lançamento, sem julgar', () => {
    const t = trendLines(trend());
    expect(t.period).toBe('qui 03/12 a qua 09/12 contra qui 26/11 a qua 02/12');
    expect(t.hours).toBe('A squad lançou 120 h, mais do que nos 5 dias úteis anteriores (90 h).');
    expect(t.days).toContain('80% agora, 70% antes');
    expect(trendLines(trend({ currentHours: 50 })).hours).toContain('menos do que');
    expect(trendLines(trend({ currentHours: 90 })).hours).toContain('o mesmo tanto');
  });

  it('período anterior sem dia esperado ou os dois sem dia esperado não inventam percentual', () => {
    expect(trendLines(trend({ previousLoggedDaysPercent: null })).days).toContain('Antes, todos estavam ausentes ou em feriado');
    expect(trendLines(trend({ previousLoggedDaysPercent: null, currentLoggedDaysPercent: null })).days).toBeNull();
  });
});

const squadWork = (extra: Partial<SprintWork> = {}): SprintWork => ({
  doneIssues: 2, doneEstimateHours: 10, doneLoggedHours: 12, doneOverEstimate: 1, doneWithoutEstimate: 0,
  openIssues: 3, openRemainingHours: 30, openWithoutEstimate: 1, ...extra,
});
const progress = (extra: Partial<SprintProgress> = {}): SprintProgress => ({
  startDate: '2026-11-30', endDate: '2026-12-11', businessDaysTotal: 10, businessDaysElapsed: 8, businessDaysRemaining: 2,
  timeElapsedPercent: 80, workDonePercent: 25, work: squadWork(), remainingCapacityHours: 28, ...extra,
});

describe('andamento da sprint', () => {
  it('conta dias, trabalho entregue e capacidade, e aponta o que vale conversar', () => {
    const l = progressLines(progress());
    expect(l.time).toBe('8 de 10 dias úteis já passaram; faltam 2, contando hoje.');
    expect(l.work).toContain('2 tarefas entregues, 3 em aberto.');
    expect(l.work).toContain('25% está entregue (10 h entregues, 30 h restantes)');
    expect(l.work).toContain('1 tarefa aberta sem estimativa fica fora dessa conta');
    expect(l.capacity).toContain('28 h');
    expect(l.notes).toEqual([
      'O tempo passou mais do que o trabalho estimado entregue. Vale conversar com a squad sobre o escopo.',
      'O trabalho estimado que falta é maior que a capacidade cadastrada até o fim da sprint.',
    ]);
  });

  it('no ritmo e com capacidade de sobra não há ponto para conversar', () => {
    const l = progressLines(progress({ workDonePercent: 75, remainingCapacityHours: 80 }));
    expect(l.notes).toEqual([]);
  });

  it('sem datas do plano só vem o trabalho; sprint que passou da data diz isso', () => {
    const l = progressLines(progress({ startDate: null, endDate: null, businessDaysTotal: null, businessDaysElapsed: null, businessDaysRemaining: null, timeElapsedPercent: null, remainingCapacityHours: null }));
    expect(l.time).toBeNull();
    expect(l.capacity).toBeNull();
    expect(l.work).not.toBeNull();
    expect(l.notes).toEqual([]);
    expect(progressLines(progress({ businessDaysRemaining: 0 })).time).toBe('Os 10 dias úteis da sprint já passaram.');
  });
});
