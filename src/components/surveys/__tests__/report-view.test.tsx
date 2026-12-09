import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReportView } from '../ReportView';
import type { SurveyQuestion, SurveyReport } from '../../../lib/surveys-api';

afterEach(cleanup);

const questions: SurveyQuestion[] = [
  { key: 'usou', title: 'Você usou?', type: 'yesno', required: true, options: [] },
  { key: 'util', title: 'Foi útil?', type: 'scale5', required: true, options: [] },
  { key: 'nps', title: 'Recomendaria?', type: 'nps', required: false, options: [] },
  { key: 'obs', title: 'O que melhorar?', type: 'text', required: false, options: [] },
];

const report = (over: Partial<SurveyReport> = {}): SurveyReport => ({
  surveyId: 's1', title: 'Jolt', identification: 'anonymous', status: 'open', responses: 42, invitedCount: 60, minResponses: 5, hidden: false,
  perDay: { '2026-12-12': 3, '2026-12-13': 8 },
  questions: [
    { key: 'usou', title: 'Você usou?', type: 'yesno', answered: 42, distribution: { yes: 36, no: 6 }, average: null, nps: null, yesShare: 85.7, comments: [] },
    { key: 'util', title: 'Foi útil?', type: 'scale5', answered: 42, distribution: { '5': 18, '4': 14, '3': 6, '2': 3, '1': 1 }, average: 4.3, nps: null, yesShare: null, comments: [] },
    { key: 'nps', title: 'Recomendaria?', type: 'nps', answered: 40, distribution: { '10': 20, '9': 4 }, average: null, nps: 38, yesShare: null, comments: [] },
    { key: 'obs', title: 'O que melhorar?', type: 'text', answered: 2, distribution: {}, average: null, nps: null, yesShare: null, comments: ['Spec grande demora.', 'Faltam modelos.'] },
  ],
  ...over,
});

describe('relatório da pesquisa', () => {
  it('mostra adesão, porcentagem de sim, média, NPS, respostas por dia e comentários', () => {
    render(<ReportView report={report()} questions={questions} />);
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText(/de 60 convidados \(70%\)/)).toBeTruthy();
    expect(screen.getByText('86%')).toBeTruthy();
    expect(screen.getByText('4,3')).toBeTruthy();
    expect(screen.getByText('+38')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Respostas por dia: 2026-12-12: 3, 2026-12-13: 8/ })).toBeTruthy();
    expect(screen.getByText(/Spec grande demora/)).toBeTruthy();
    expect(screen.getAllByText('Sim').length).toBeGreaterThan(0);
  });

  it('abaixo do mínimo só mostra quantas respostas faltam, sem números', () => {
    render(<ReportView report={report({ hidden: true, responses: 2, minResponses: 5, questions: [], perDay: {} })} questions={questions} />);
    expect(screen.getByText('Relatório ainda indisponível')).toBeTruthy();
    expect(screen.getByText(/2 de 5 respostas/)).toBeTruthy();
    expect(screen.queryByText('Respostas por dia')).toBeNull();
  });
});
