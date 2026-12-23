import { describe, expect, it } from 'vitest';
import { periodRange, type WorkItem } from '../meu-trabalho';
import {
  PLAIN_CALENDAR, closingText, dailyText, dayBars, groupByDay, groupByParent, lastWorkedDay, leadershipText, onlyDays, stackTotals, workCsv,
} from '../meu-trabalho-visao';

const item = (o: Partial<WorkItem>): WorkItem => ({ chave: 'VD-1', titulo: 'Título', tipo: 'Tarefa', horas: 1, ultimoDia: '2026-12-21', stack: '', observacao: '', ...o });
const TODAY = '2026-12-22'; // terça
const ITEMS = [
  item({ chave: 'VD-12', titulo: 'Codificação', horas: 9, stack: 'Java', principal: 'VD-10', principalTitulo: 'Importar pedidos', observacao: 'Lote grande', herdadaDe: 'VD-10', dias: { '2026-12-18': 6, '2026-12-21': 3 } }),
  item({ chave: 'VD-13', titulo: 'Teste', horas: 2, stack: 'Java', principal: 'VD-10', principalTitulo: 'Importar pedidos', observacao: 'Lote grande', herdadaDe: 'VD-10', dias: { '2026-12-21': 2 } }),
  item({ chave: 'MEU-3', titulo: 'Apoio', horas: 5, manual: true, dias: { '2026-12-22': 5 } }),
];

describe('períodos', () => {
  const hoje = new Date(2026, 11, 22);
  it('semana começa na segunda, mês no dia 1 e a sprint não passa de hoje', () => {
    expect(periodRange('semana', null, hoje)).toEqual({ de: '2026-12-21', ate: TODAY });
    expect(periodRange('semana', null, new Date(2026, 11, 20))).toEqual({ de: '2026-12-14', ate: '2026-12-20' });
    expect(periodRange('mes', null, hoje)).toEqual({ de: '2026-12-01', ate: TODAY });
    expect(periodRange('sprint', { de: '2026-12-10', ate: '2026-12-24' }, hoje)).toEqual({ de: '2026-12-10', ate: TODAY });
    expect(periodRange('sprint', { de: '2026-12-01', ate: '2026-12-18' }, hoje)).toEqual({ de: '2026-12-01', ate: '2026-12-18' });
  });
});

describe('horas por dia', () => {
  it('mostra os dias úteis, marca o vazio que já passou e respeita a folga', () => {
    const bars = dayBars(ITEMS, '2026-12-16', '2026-12-25', { ...PLAIN_CALENDAR, folgas: { '2026-12-17': 'Folga', '2026-12-25': 'Natal' } }, TODAY);
    expect(bars.map((b) => b.id)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
    expect(bars.filter((b) => b.empty).map((b) => b.id)).toEqual(['2026-12-16']);
    expect(bars[1].off).toBe('Folga');
    expect(bars[3].hours).toBe(5);
    expect(bars[4].label).toBe('Hoje');
  });

  it('fim de semana só aparece quando teve hora', () => {
    const bars = dayBars([item({ dias: { '2026-12-19': 2 } })], '2026-12-18', '2026-12-21', PLAIN_CALENDAR, TODAY);
    expect(bars.map((b) => b.id)).toEqual(['2026-12-18', '2026-12-19', '2026-12-21']);
  });

  it('período longo junta por semana sem perder hora', () => {
    const bars = dayBars(ITEMS, '2026-10-01', TODAY, PLAIN_CALENDAR, TODAY);
    expect(bars.length).toBeLessThan(20);
    expect(bars.reduce((a, b) => a + b.hours, 0)).toBe(16);
  });
});

describe('agrupamentos', () => {
  it('por principal junta as subtarefas e separa o que é fora do Jira', () => {
    expect(groupByParent(ITEMS).map((g) => [g.name, g.hours])).toEqual([['VD-10 · Importar pedidos', 11], ['Fora do Jira', 5]]);
  });

  it('por dia mostra as horas daquele dia e guarda o total de verdade', () => {
    const g = groupByDay(ITEMS);
    expect(g.map((x) => [x.name, x.hours])).toEqual([['Terça, 22/12', 5], ['Segunda, 21/12', 5], ['Sexta, 18/12', 6]]);
    expect(g[2].items[0]).toMatchObject({ horas: 6, horasTotais: 9 });
  });

  it('filtrar um dia deixa só o que teve hora nele', () => {
    expect(onlyDays(ITEMS, new Set(['2026-12-21'])).map((i) => [i.chave, i.horas, i.horasTotais])).toEqual([['VD-12', 3, 9], ['VD-13', 2, 2]]);
  });

  it('sem stack fica por último', () => {
    expect(stackTotals(ITEMS)).toEqual([{ name: 'Java', hours: 11, count: 2 }, { name: 'Sem stack', hours: 5, count: 1 }]);
  });
});

describe('resumos', () => {
  it('daily: ontem, hoje e atenção', () => {
    expect(dailyText(ITEMS, TODAY, ['VD-9 está parado há 4 dias'])).toBe(
      'Ontem: VD-12 Codificação (Importar pedidos) (3 h); VD-13 Teste (Importar pedidos) (2 h).\nHoje: Apoio (5 h), até agora.\nAtenção: VD-9 está parado há 4 dias.',
    );
  });

  it('daily de segunda fala da sexta pelo nome', () => {
    expect(lastWorkedDay(ITEMS, '2026-12-21')).toBe('2026-12-18');
    expect(dailyText(ITEMS, '2026-12-21').split('\n')[0]).toContain('Sexta, 18/12: VD-12');
  });

  it('1:1 traz a maior frente e não repete a mesma observação', () => {
    const t = leadershipText(ITEMS, '2026-12-09', TODAY);
    expect(t).toContain('16 h em 3 tarefas');
    expect(t).toContain('Maior frente: VD-10 · Importar pedidos, com 11 h.');
    expect(t.match(/Lote grande/g)).toHaveLength(1);
    expect(t).toContain('Fora do Jira: Apoio (5 h).');
  });

  it('fechamento por stack diz o que falta marcar', () => {
    expect(closingText(ITEMS, '2026-12-01', TODAY)).toBe('De 01/12 a 22/12: 16 h.\nPor stack: Java 11 h.\nAinda sem stack: 5 h em 1 tarefa.');
  });
});

describe('planilha', () => {
  it('usa ponto e vírgula, vírgula decimal, aspas quando precisa e não deixa virar fórmula', () => {
    const csv = workCsv([item({ titulo: 'a;"b"', horas: 1.5, observacao: '=1+1' })]);
    expect(csv.startsWith('\uFEFFIssue;Nome')).toBe(true);
    expect(csv).toContain('VD-1;"a;""b""";Tarefa;;;21/12/2026;1,5;;\'=1+1');
  });
});
