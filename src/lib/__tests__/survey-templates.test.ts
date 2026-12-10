import { describe, expect, it } from 'vitest';
import { SURVEY_TEMPLATES, applyTemplate, getSurveyTemplate } from '../survey-templates';
import { emptySurvey, hasErrors, needsOptions, validateSurvey } from '../survey-form';

describe('modelos da pesquisa livre', () => {
  it('todo modelo gera uma pesquisa válida depois de dar título', () => {
    for (const t of SURVEY_TEMPLATES) {
      const s = applyTemplate({ ...emptySurvey(), title: 'x' }, t.id);
      const withTitle = { ...s, title: s.title || 'x' };
      expect(hasErrors(validateSurvey(withTitle)), t.id).toBe(t.id === 'blank');
    }
  });

  it('cada aplicação gera chaves novas, sem compartilhar perguntas entre pesquisas', () => {
    const a = applyTemplate(emptySurvey(), 'tool');
    const b = applyTemplate(emptySurvey(), 'tool');
    const keys = new Set([...a.questions, ...b.questions].map((q) => q.key));
    expect(keys.size).toBe(a.questions.length + b.questions.length);
  });

  it('perguntas de escolha vêm com opções e as demais sem', () => {
    const w = applyTemplate(emptySurvey(), 'work');
    for (const q of w.questions) expect(q.options.length > 0).toBe(needsOptions(q.type));
  });

  it('mantém o que a pessoa já escreveu e o que não é do modelo', () => {
    const base = { ...emptySurvey(), title: 'Meu título', intro: 'Minha abertura', closesAt: '2026-12-31', invitedCount: 20, reportViewerEmails: ['a@totvs.com.br'] };
    const s = applyTemplate(base, 'nps');
    expect(s.title).toBe('Meu título');
    expect(s.intro).toBe('Minha abertura');
    expect(s.closesAt).toBe('2026-12-31');
    expect(s.invitedCount).toBe(20);
    expect(s.reportViewerEmails).toEqual(['a@totvs.com.br']);
    expect(s.subjectKind).toBe('free');
    expect(s.questions.map((q) => q.type)).toEqual(['nps', 'text']);
  });

  it('o modelo da ferramenta preenche título e abertura quando vazios e é anônimo', () => {
    const s = applyTemplate(emptySurvey(), 'tool');
    expect(s.title).toBe(getSurveyTemplate('tool').title);
    expect(s.identification).toBe('anonymous');
    expect(s.subjectKind).toBe('tool');
  });
});
