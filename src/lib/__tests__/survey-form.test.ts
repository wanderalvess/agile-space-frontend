import { describe, expect, it } from 'vitest';
import {
  answeredCount, cleanSurvey, emptySurvey, firstMissing, hasErrors, inputFromView, newQuestion, parseEmails, parseServerDate, reportToCsv, surveyLink, toAnswers, validateSurvey, valueLabel, valueOrder,
} from '../survey-form';

describe('formulário de pesquisa', () => {
  it('nasce válido só depois de ter título; sem pergunta preenchida acusa a pergunta', () => {
    const s = emptySurvey();
    const e = validateSurvey(s);
    expect(e.title).toBeTruthy();
    expect(Object.keys(e.byQuestion)).toHaveLength(1);
    s.title = 'Jolt';
    s.questions[0].title = 'Foi útil?';
    expect(hasErrors(validateSurvey(s))).toBe(false);
  });

  it('escolha única e várias opções pedem 2 opções diferentes', () => {
    const s = emptySurvey();
    s.title = 'T';
    const q = { ...newQuestion('single'), title: 'Qual?', options: ['A', ''] };
    s.questions = [q];
    expect(validateSurvey(s).byQuestion[q.key]).toMatch(/2 opções/);
    s.questions = [{ ...q, options: ['A', 'A'] }];
    expect(validateSurvey(s).byQuestion[q.key]).toMatch(/diferentes/);
    s.questions = [{ ...q, options: ['A', 'B'] }];
    expect(hasErrors(validateSurvey(s))).toBe(false);
  });

  it('limpa o corpo: aparar textos e remover opções vazias; perguntas sem opções não levam opções', () => {
    const s = emptySurvey();
    s.title = '  Jolt  ';
    s.questions = [{ ...newQuestion('multi'), title: ' P ', options: [' A ', '', 'B'] }, { ...newQuestion('text'), title: 'T' }];
    const out = cleanSurvey(s);
    expect(out.title).toBe('Jolt');
    expect(out.questions[0]).toMatchObject({ title: 'P', options: ['A', 'B'] });
    expect(out.questions[1].options).toEqual([]);
  });

  it('respostas: conta as feitas, acha a primeira obrigatória faltando e monta o envio sem campos vazios', () => {
    const qs = [{ ...newQuestion('yesno'), key: 'a', title: 'A' }, { ...newQuestion('text'), key: 'b', title: 'B', required: false }, { ...newQuestion('multi'), key: 'c', title: 'C', options: ['x', 'y'], required: false }];
    expect(firstMissing(qs, {})?.key).toBe('a');
    const answers = { a: { value: 'yes' }, b: { text: '   ' }, c: { values: ['x'] } };
    expect(firstMissing(qs, answers)).toBeNull();
    expect(answeredCount(qs, answers)).toBe(2);
    expect(toAnswers(qs, answers)).toEqual([{ questionKey: 'a', value: 'yes' }, { questionKey: 'c', values: ['x'] }]);
  });

  it('rótulos e ordem do relatório', () => {
    expect(valueLabel('yesno', 'yes')).toBe('Sim');
    expect(valueLabel('traffic', 'red')).toBe('Ruim');
    expect(valueLabel('emoji', 'happy')).toBe('Bom');
    expect(valueOrder({ type: 'scale5', options: [] })).toEqual(['5', '4', '3', '2', '1']);
    expect(valueOrder({ type: 'single', options: ['x', 'y'] })).toEqual(['x', 'y']);
    expect(surveyLink('https://portal', 'abc')).toBe('https://portal/pesquisa/abc');
  });

  it('e-mails colados: separa por vírgula, espaço ou linha, ignora repetidos e aponta os inválidos', () => {
    expect(parseEmails('A@x.com, b@x.com;\nA@x.com  ruim')).toEqual({ valid: ['a@x.com', 'b@x.com'], invalid: ['ruim'] });
    expect(parseEmails('   ')).toEqual({ valid: [], invalid: [] });
  });

  it('edição troca só quem vê o relatório', () => {
    const view = { id: 's', creatorId: 'u', status: 'open', createdAt: '', closedAt: null, responseCount: 0, reportViewers: [], title: 'T', intro: null, subjectKind: 'tool', subjectName: null, subjectOwner: null, identification: 'anonymous', minResponses: 5, invitedCount: null, closesAt: null, questions: [] } as never;
    expect(inputFromView(view, ['a@x.com'])).toMatchObject({ title: 'T', intro: '', subjectName: '', reportViewerEmails: ['a@x.com'], minResponses: 5 });
  });

  it('CSV do relatório: agregados e comentários, ponto e vírgula, e texto que parece fórmula vira texto', () => {
    const csv = reportToCsv({
      surveyId: 's', title: 'Jolt; "teste"', identification: 'anonymous', status: 'open', responses: 4, invitedCount: null, minResponses: 0, hidden: false, perDay: { '2026-12-13': 4 },
      questions: [
        { key: 'u', title: 'Útil?', type: 'scale5', answered: 4, distribution: { '5': 3, '4': 1 }, average: 4.8, nps: null, yesShare: null, comments: [] },
        { key: 'o', title: 'Melhorar?', type: 'text', answered: 1, distribution: {}, average: null, nps: null, yesShare: null, comments: ['=HYPERLINK("x")'] },
      ],
    }, [{ key: 'u', title: 'Útil?', type: 'scale5', required: true, options: [] }]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Pesquisa;"Jolt; ""teste"""');
    expect(lines).toContain('Útil?;scale5;5;3');
    expect(lines).toContain('Útil?;scale5;Média;4.8');
    expect(lines.some((l) => l.includes("'=HYPERLINK"))).toBe(true);
    expect(lines).toContain('2026-12-13;4');
  });
});

describe('parseServerDate', () => {
  it('sem fuso na string, trata como UTC (não como horário local)', () => {
    expect(parseServerDate('2026-12-09T05:55:50.268432')?.toISOString()).toBe('2026-12-09T05:55:50.268Z');
  });
  it('com Z ou deslocamento, respeita o fuso', () => {
    expect(parseServerDate('2026-12-09T05:55:50Z')?.toISOString()).toBe('2026-12-09T05:55:50.000Z');
    expect(parseServerDate('2026-12-09T02:55:50-03:00')?.toISOString()).toBe('2026-12-09T05:55:50.000Z');
  });
  it('vazio ou inválido devolve null', () => {
    expect(parseServerDate(null)).toBeNull();
    expect(parseServerDate('lixo')).toBeNull();
  });
});
