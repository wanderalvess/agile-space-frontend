import { describe, expect, it } from 'vitest';
import { REPORT_PANELS } from '../jira-reports';
import {
  DEFAULT_QUESTION, METRIC_QUESTIONS, PANEL_WHEN_TO_USE, isSuggestedFor, questionById, questionHref, resolveQuestion, visibleQuestions,
} from '../squad-metrics-questions';

describe('perguntas das Métricas', () => {
  it('a lista começa por "A sprint vai fechar?" e cada pergunta tem id único, dica e "quando usar"', () => {
    expect(METRIC_QUESTIONS[0].title).toBe('A sprint vai fechar?');
    expect(new Set(METRIC_QUESTIONS.map((q) => q.id)).size).toBe(METRIC_QUESTIONS.length);
    for (const q of METRIC_QUESTIONS) {
      expect(q.title.endsWith('?') || q.id === 'papel').toBe(true);
      expect(q.hint.length).toBeGreaterThan(0);
      expect(q.whenToUse.endsWith('.')).toBe(true);
    }
  });

  it('a pergunta das discrepâncias leva o filtro de tipo na URL', () => {
    expect(questionById('discrepancias').kind).toBe('discrepancias');
    expect(questionHref('discrepancias')).toBe('/squad/metricas?pergunta=discrepancias');
    expect(questionHref('discrepancias', { tipo: 'SEM_ESTIMATIVA' })).toBe('/squad/metricas?pergunta=discrepancias&tipo=SEM_ESTIMATIVA');
    expect(resolveQuestion('discrepancias')).toBe('discrepancias');
  });

  it('nenhum texto usa a palavra "engenharia"', () => {
    const all = JSON.stringify([METRIC_QUESTIONS, PANEL_WHEN_TO_USE]).toLowerCase();
    expect(all).not.toContain('engenharia');
  });

  it('cada gráfico do catálogo tem a sua frase "quando usar" e pertence a alguma pergunta', () => {
    const used = new Set(METRIC_QUESTIONS.flatMap((q) => q.panels ?? []));
    for (const p of REPORT_PANELS) {
      expect(PANEL_WHEN_TO_USE[p.id]).toBeTruthy();
      expect(used.has(p.id)).toBe(true);
    }
  });

  it('pergunta pelo nome, e o ?view= antigo cai na equivalente', () => {
    expect(resolveQuestion('trava')).toBe('trava');
    expect(resolveQuestion(' Tempo ')).toBe('tempo');
    expect(resolveQuestion(undefined)).toBe(DEFAULT_QUESTION);
    expect(resolveQuestion('nada')).toBe(DEFAULT_QUESTION);
    expect(resolveQuestion(null, 'desempenho')).toBe('desempenho');
    expect(resolveQuestion(null, 'paineis')).toBe('papel');
    expect(resolveQuestion('entrega', 'paineis')).toBe('entrega');
  });

  it('endereços em português minúsculo, sem acento; a primeira pergunta fica sem query', () => {
    expect(questionHref()).toBe('/squad/metricas');
    expect(questionHref('sprint')).toBe('/squad/metricas');
    expect(questionHref('trava')).toBe('/squad/metricas?pergunta=trava');
    expect(questionHref('papel', { papel: 'agile-master' })).toBe('/squad/metricas?pergunta=papel&papel=agile-master');
    expect(questionHref('trava', { papel: 'member' })).toBe('/squad/metricas?pergunta=trava');
    for (const q of METRIC_QUESTIONS) expect(q.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it('qualidade e tribo só aparecem para quem vê a aba do painel correspondente', () => {
    const dev = visibleQuestions(['custom', 'member']).map((q) => q.id);
    expect(dev).not.toContain('qualidade');
    expect(dev).not.toContain('tribo');
    expect(dev).toContain('sprint');
    const lead = visibleQuestions(['custom', 'tech-lead', 'tribe-level']).map((q) => q.id);
    expect(lead).toEqual(expect.arrayContaining(['qualidade', 'tribo']));
  });

  it('marca a pergunta sugerida para o papel', () => {
    expect(isSuggestedFor(questionById('qualidade'), 'tech-lead')).toBe(true);
    expect(isSuggestedFor(questionById('qualidade'), 'member')).toBe(false);
    expect(isSuggestedFor(questionById('qualidade'), null)).toBe(false);
  });
});
