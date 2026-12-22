import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BrainstormLobbyRow } from '../../../lib/brainstorming-lobby';

vi.mock('next/navigation', () => ({ usePathname: () => '/brainstorming', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
// A casca do portal (cabeçalho, busca, conta) tem contexto próprio: aqui vale o miolo do hub.
vi.mock('../../page/PageShell', () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

vi.mock('../../rituals/RitualTabs', () => ({ RitualTabs: () => null }));

import { BrainstormLobbyView, type BrainstormLobbyViewProps } from '../BrainstormLobbyView';

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList);
  (globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(cleanup);

const ID = '3f9a2c71-5d0e-4b86-a1c4-7e2d8b90f315';

const rows: BrainstormLobbyRow[] = [
  { id: 'a', title: 'Redesenho do onboarding', team: 'PHOENIX', createdAt: '2026-10-15T10:00:00Z', phase: 'prioritization', creatorId: 'me', ideas: 23, people: 9, status: 'LIVE' },
  { id: 'b', title: 'Ideias para o Dia do Cliente', team: 'PHOENIX', createdAt: '2026-09-30T10:00:00Z', phase: 'actions', creatorId: 'outra', ideas: 41, people: 11, status: 'FINISHED' },
];

function setup(props: Partial<BrainstormLobbyViewProps> = {}) {
  const handlers = { onRetry: vi.fn(), onNew: vi.fn(), onJoin: vi.fn(), onOpen: vi.fn(), onDelete: vi.fn(async () => {}) };
  const view = render(<BrainstormLobbyView state="ready" rows={rows} currentUserId="me" isCreating={false} now={Date.parse('2026-10-17T12:00:00Z')} {...handlers} {...props} />);
  return { ...view, handlers };
}

describe('hub do Brainstorming', () => {
  it('o Guia lista as cinco etapas reais e o jeito de votar, todas (nada de cortar a lista)', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Guia' }));
    const how = screen.getByRole('region', { name: 'Como funciona' });
    for (const title of ['1. Mural', '2. Teia', '3. Grupos', '4. Matriz', '5. Plano', 'Votos o tempo todo']) {
      expect(within(how).getByText(title)).toBeTruthy();
    }
    expect(within(how).queryByText(/Votação/)).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Dicas' })).getByText('Zero julgamento')).toBeTruthy();
  });

  it('última sessão com etapa, contagens e Retomar', () => {
    const { handlers } = setup({ lastDetail: { ideas: 23, people: 9, groups: 5 } });
    const last = screen.getByRole('region', { name: 'Em andamento' });
    expect(within(last).getByText('Redesenho do onboarding')).toBeTruthy();
    expect(last.textContent).toContain('23 ideias · 9 pessoas · 5 grupos');
    expect(within(screen.getByRole('list', { name: 'Etapas' })).getByText('Matriz').closest('li')?.getAttribute('aria-current')).toBe('step');
    fireEvent.click(within(last).getByRole('button', { name: /Retomar/ }));
    expect(handlers.onOpen).toHaveBeenCalledWith('a');
  });

  it('mostra Aberto/Encerrado de verdade e filtra por eles', () => {
    const withStatus: BrainstormLobbyRow[] = [
      { ...rows[0], boardStatus: 'OPEN', facilitatorId: 'me' },
      { ...rows[1], boardStatus: 'FINISHED', status: 'FINISHED' },
    ];
    setup({ rows: withStatus });
    const table = screen.getByRole('table', { name: 'Brainstormings' });
    expect(within(table).getAllByText('Encerrado').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Aberto').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Encerrados 1' }));
    expect(within(table).queryByText('Redesenho do onboarding')).toBeNull();
    expect(within(table).getByText('Ideias para o Dia do Cliente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abertos 1' }));
    expect(within(table).getByText('Redesenho do onboarding')).toBeTruthy();
    expect(within(table).queryByText('Ideias para o Dia do Cliente')).toBeNull();
  });

  it('apagar e "você facilita" seguem o facilitador atual, não o criador', () => {
    setup({ rows: [{ ...rows[0], creatorId: 'me', facilitatorId: 'bia', boardStatus: 'OPEN' }, { ...rows[1], creatorId: 'outra', facilitatorId: 'me', boardStatus: 'OPEN' }] });
    expect(screen.queryByRole('button', { name: 'Apagar Redesenho do onboarding' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Apagar Ideias para o Dia do Cliente' })).toBeTruthy();
  });

  it('entrar por link colado extrai o ID em minúsculas', () => {
    const { handlers } = setup();
    const input = screen.getByLabelText('Entrar com o código ou link');
    fireEvent.change(input, { target: { value: `https://portal.espacoagil.com.br/brainstorming/${ID.toUpperCase()}?x=1` } });
    expect(screen.getByText(ID)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(handlers.onJoin).toHaveBeenCalledWith(ID);
  });

  it('texto que não é ID nem link não abre sala e avisa', () => {
    const { handlers } = setup();
    fireEvent.change(screen.getByLabelText('Entrar com o código ou link'), { target: { value: 'duas palavras' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(handlers.onJoin).not.toHaveBeenCalled();
    expect(screen.getByText(/não parece um código nem um link/)).toBeTruthy();
  });

  it('o botão de entrar fica desabilitado com o campo vazio', () => {
    setup();
    expect((screen.getByRole('button', { name: 'Entrar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('tabela da squad: filtro, busca e contador', () => {
    setup();
    const table = screen.getByRole('table', { name: 'Brainstormings' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'No plano 1' }));
    expect(within(screen.getByRole('table', { name: 'Brainstormings' })).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText(/^1 de 2 na lista/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Todos 2' }));
    fireEvent.change(screen.getByLabelText('Buscar brainstorming por nome'), { target: { value: 'onboarding' } });
    expect(screen.getByText(/^1 de 2 na lista/)).toBeTruthy();
  });

  it('só o facilitador vê "Apagar", e a exclusão pede confirmação', async () => {
    const { handlers } = setup();
    expect(screen.queryByRole('button', { name: 'Apagar Ideias para o Dia do Cliente' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar Redesenho do onboarding' }));
    expect(handlers.onDelete).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Apagar brainstorming' })); });
    expect(handlers.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('Novo brainstorming chama a criação e fica desabilitado enquanto cria', () => {
    const { handlers, unmount } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Novo brainstorming/ }));
    expect(handlers.onNew).toHaveBeenCalled();
    unmount();
    setup({ isCreating: true });
    expect((screen.getByRole('button', { name: /Novo brainstorming/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('primeira sessão: diz o que vai aparecer', () => {
    setup({ rows: [] });
    expect(screen.getByText('Nenhum brainstorming ainda')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver o guia' })).toBeTruthy();
  });

  it('erro: só a lista mostra o erro, com tentar de novo; criar e entrar seguem', () => {
    const { handlers } = setup({ state: 'error', rows: [] });
    expect(screen.getByText('Não foi possível carregar os brainstormings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(handlers.onRetry).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Novo brainstorming/ })).toBeTruthy();
  });

  it('sem squad ativa: aviso com atalho para as squads', () => {
    setup({ state: 'no-squad', rows: [] });
    expect(screen.getByText('Escolha uma squad para ver os brainstormings')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver minhas squads' }).getAttribute('href')).toBe('/squad');
  });

  it('salas abertas só neste navegador continuam acessíveis quando o servidor falha', () => {
    setup({ state: 'error', rows: [{ id: 'z', title: 'Só aqui', team: '', createdAt: '2026-10-16T10:00:00Z', localOnly: true }] });
    fireEvent.click(screen.getByRole('tab', { name: 'Abertos neste navegador 1' }));
    expect(screen.getByText('aberta neste navegador')).toBeTruthy();
  });
});
