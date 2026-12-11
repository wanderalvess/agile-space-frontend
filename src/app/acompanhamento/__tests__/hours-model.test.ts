import { describe, expect, it } from 'vitest';
import type { PersonHours, SquadHours } from '../api';
import { cellLabel, dayLabel, deliveredText, formatHours, habitText, oneOnOneSummary, openText, riskText, statusNote, summarize, typeMixText, zeroOnLastDay } from '../hours-model';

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
    expect(formatHours(6)).toBe('6h');
    expect(formatHours(1.5)).toBe('1,5h');
    expect(formatHours(0)).toBe('0h');
    expect(formatHours(null)).toBe('—');
  });

  it('descrição de célula diz "de 6h" com capacidade e nunca chama não lido de 0h', () => {
    expect(cellLabel('2026-12-09', 3, 6)).toBe('qua 09/12: 3h de 6h');
    expect(cellLabel('2026-12-09', 3, null)).toBe('qua 09/12: 3h');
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
  it('soma o último dia, conta 0h e calcula a média só sobre o que foi lido', () => {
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

  it('sem nenhum dado lido a média é nula (a tela mostra traço, não 0h)', () => {
    const s = summarize(DAYS, [squad('A', [person('Ana', [null, null, null])], { status: 'ERROR', asOf: null })]);
    expect(s.avgPerPersonDay).toBeNull();
    expect(s.people).toBe(0);
  });

  it('pessoas com 0h no último dia por squad', () => {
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
    expect(typeMixText(types)).toBe('Subtarefa 6h · Bug 2,5h · História 2h · mais 1 tipo');
    expect(typeMixText(types, 5)).toBe('Subtarefa 6h · Bug 2,5h · História 2h · Spike 1h');
    expect(typeMixText([])).toBe('Sem lançamento no período');
  });
});

describe('sprint em palavras', () => {
  it('entregues: estimado, lançado, os que passaram e os sem estimativa', () => {
    expect(deliveredText(work)).toBe('3 tarefas entregues: estimadas em 8h, 9h lançadas; 1 passou do estimado; 1 sem estimativa');
  });

  it('entregues sem nenhuma estimativa não comparam horas', () => {
    expect(deliveredText({ ...work, doneIssues: 2, doneWithoutEstimate: 2, doneEstimateHours: 0, doneLoggedHours: 7, doneOverEstimate: 0 })).toBe('2 tarefas entregues, nenhuma com estimativa');
    expect(deliveredText({ ...work, doneIssues: 0 })).toBeNull();
  });

  it('em aberto: restante e as sem estimativa', () => {
    expect(openText(work)).toBe('2 tarefas em aberto, 12h restantes');
    expect(openText({ ...work, openIssues: 1, openRemainingHours: 0, openWithoutEstimate: 1 })).toBe('1 tarefa em aberto (1 sem estimativa)');
    expect(openText({ ...work, openIssues: 0 })).toBeNull();
  });

  it('aviso de entrega usa horas quando há estimativa e tarefas quando não há', () => {
    const base = { parentKey: 'ENT-1', parentTitle: 'Cadastro', ownerAccountId: 'ana', ownerName: 'Ana', openIssues: 3, ownerSharePercent: 100 };
    expect(riskText({ ...base, remainingHours: 16 })).toBe('ENT-1 Cadastro: 16h restantes, 100% com Ana');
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
    expect(text).toContain('Horas lançadas: 4h em 1 de 3 dias (capacidade cadastrada: 6h/dia)');
    expect(text).toContain('Hábito de lançamento: 2 dias úteis sem lançamento');
    expect(text).toContain('Onde foram as horas: Bug 4h');
    expect(text).toContain('Sprint (Sprint 9): 3 tarefas entregues');
    expect(text).toContain('- ENT-1 Cadastro: 10h restantes, 90% com Ana');
    expect(text).toContain('Houve ausência, folga ou outro motivo');
    expect(text).toContain('Quem poderia apoiar as entregas');
    expect(text).toContain('não produtividade');
  });

  it('sem leitura do Jira não inventa horas, e sem nada a perguntar não abre a seção de perguntas', () => {
    const none = oneOnOneSummary({ person: person('Beto', [null, null, null], { habit: 'UNKNOWN' }), days, squadName: 'S', sprintName: null, risks: [] });
    expect(none).toContain('não consegui ler do Jira');
    expect(none).not.toContain('Para conversar:');
    expect(none).not.toContain('Sprint');
  });
});
