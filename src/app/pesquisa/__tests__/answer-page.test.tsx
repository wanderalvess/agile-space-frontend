import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  auth: { current: { isAuthenticated: false } as Record<string, unknown> },
  get: vi.fn(),
  anon: vi.fn(),
  respond: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 's1' }), usePathname: () => '/pesquisa/s1', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
// Cabeçalho e rodapé do portal dependem de sessão, squad e roteador: aqui só importa o conteúdo da pesquisa.
vi.mock('../../../components/layout/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('../../../components/layout/AppFooter', () => ({ AppFooter: () => null }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => h.auth.current }));
vi.mock('../../../lib/surveys-api', async (orig) => ({
  ...(await orig<typeof import('../../../lib/surveys-api')>()),
  publicSurveysApi: { get: (...a: unknown[]) => h.get(...a), respondAnonymous: (...a: unknown[]) => h.anon(...a) },
  surveysApi: { respond: (...a: unknown[]) => h.respond(...a) },
}));

import AnswerSurveyPage from '../[id]/page';

const survey = (over: Record<string, unknown> = {}) => ({
  id: 's1', title: 'O que você achou do Jolt?', intro: 'Leva 2 minutos.', subjectKind: 'tool', subjectName: 'Jolt Sandbox', subjectOwner: 'Fulano',
  identification: 'anonymous', open: true, minResponses: 5, closesAt: null,
  questions: [
    { key: 'usou', title: 'Você usou?', type: 'yesno', required: true, options: [] },
    { key: 'util', title: 'Foi útil?', type: 'scale5', required: true, options: [] },
    { key: 'obs', title: 'O que melhorar?', type: 'text', required: false, options: [] },
  ],
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  h.auth.current = { isAuthenticated: false };
  h.get.mockReset().mockResolvedValue(survey());
  h.anon.mockReset().mockResolvedValue(undefined);
  h.respond.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('responder pesquisa', () => {
  it('anônima: abre sem login, avisa que não guarda quem é e envia pelo endpoint público', async () => {
    render(<AnswerSurveyPage />);
    expect(await screen.findByText('O que você achou do Jolt?')).toBeTruthy();
    expect(screen.getByText(/Sobre Jolt Sandbox, criado por Fulano/)).toBeTruthy();
    expect(screen.getByText(/Resposta anônima, sem login/)).toBeTruthy();
    expect(screen.queryByText('Entre para responder')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Responda: Você usou\?/);
    expect(h.anon).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    await waitFor(() => expect(h.anon).toHaveBeenCalledWith('s1', [{ questionKey: 'usou', value: 'yes' }, { questionKey: 'util', value: '4' }]));
    expect(await screen.findByText('Obrigado!')).toBeTruthy();
    expect(h.respond).not.toHaveBeenCalled();
  });

  it('com nome ou confidencial: visitante é convidado a entrar; logado responde pelo endpoint autenticado', async () => {
    h.get.mockResolvedValue(survey({ identification: 'identified' }));
    const { unmount } = render(<AnswerSurveyPage />);
    expect(await screen.findByText('Entre para responder')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar respostas' })).toBeNull();
    unmount();

    h.auth.current = { isAuthenticated: true };
    render(<AnswerSurveyPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    await waitFor(() => expect(h.respond).toHaveBeenCalledTimes(1));
    expect(h.anon).not.toHaveBeenCalled();
  });

  it('pesquisa encerrada não mostra o formulário e erro do servidor aparece na tela', async () => {
    h.get.mockResolvedValue(survey({ open: false }));
    const { unmount } = render(<AnswerSurveyPage />);
    expect(await screen.findByText('Esta pesquisa já foi encerrada')).toBeTruthy();
    unmount();

    h.get.mockResolvedValue(survey());
    h.anon.mockRejectedValue(Object.assign(new Error('Este navegador já respondeu esta pesquisa.'), { name: 'CeremonyApiError', status: 409 }));
    render(<AnswerSurveyPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });
});
