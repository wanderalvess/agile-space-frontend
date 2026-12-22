import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkResult } from '@/lib/meu-trabalho';
import { destaquesDoPortal, destaquesDoTrabalho, type NumerosDoAno } from '@/lib/retrospectiva-ano';
import { anoDaRetrospectiva } from '@/lib/temporadas';
import { safeHref } from '@/lib/safe-url';
import { RetrospectivaDoAno } from '../RetrospectivaDoAno';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), list: vi.fn(), numeros: vi.fn() }));
vi.mock('@/app/squad/jira-reports-api', () => ({ uiPreferencesApi: { get: api.get, put: api.put } }));
vi.mock('@/components/workspace/meu-trabalho-api', () => ({ meuTrabalhoApi: { list: api.list } }));
const rota = vi.hoisted(() => ({ busca: '', replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: rota.replace }), useSearchParams: () => new URLSearchParams(rota.busca) }));
vi.mock('../retrospectiva-api', () => ({ buscarNumerosDoAno: api.numeros }));

const NUMEROS: NumerosDoAno = { ano: 2026, pokerSalas: 6, pokerTarefas: 48, pokerConsensos: 12, retros: 9, retroCartoes: 1, retroVotosRecebidos: 1, ideias: 0 };
const ZERO: NumerosDoAno = { ano: 2026, pokerSalas: 0, pokerTarefas: 0, pokerConsensos: 0, retros: 0, retroCartoes: 0, retroVotosRecebidos: 0, ideias: 0 };
const item = (chave: string, tipo: string, horas: number) => ({ chave, titulo: chave, tipo, horas, ultimoDia: '2026-12-01', stack: '', observacao: '', manual: false });
const TRABALHO = { de: '', ate: '', horasTotais: 1234.5, truncado: false, jiraUrl: '', itens: [item('VD-1', 'Bug', 4), item('VD-2', 'História', 30.5), item('VD-3', 'Bug', 2)] } as unknown as WorkResult;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:00:00-03:00') });
  rota.busca = '';
  rota.replace.mockReset();
  localStorage.clear();
  api.get.mockReset().mockResolvedValue(null);
  api.put.mockReset().mockResolvedValue(2026);
  api.list.mockReset().mockResolvedValue(TRABALHO);
  api.numeros.mockReset().mockResolvedValue(NUMEROS);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const abrir = () => render(<ul><RetrospectivaDoAno nome="Ana" /></ul>);
const respira = () => new Promise((r) => setTimeout(r, 20));

describe('período', () => {
  it.each([
    ['2026-12-14T23:59:00-03:00', null],
    ['2026-12-15T00:00:00-03:00', 2026],
    ['2027-01-01T02:30:00Z', 2026],
    ['2027-01-05T23:59:00-03:00', 2026],
    ['2027-01-06T00:00:00-03:00', null],
  ])('%s → %s', (quando, ano) => expect(anoDaRetrospectiva(new Date(quando))).toBe(ano));
});

describe('destaques', () => {
  it('zero não vira cartão e o singular fica certo', () => {
    expect(destaquesDoPortal(ZERO)).toEqual([]);
    expect(destaquesDoPortal(NUMEROS).map((d) => `${d.valor} ${d.rotulo} | ${d.detalhe ?? ''}`)).toEqual([
      '48 tarefas votadas no Poker | em 12, todos votaram igual',
      '9 retros com o time | ',
      '1 cartão seu nas retros | 1 voto recebido do time',
    ]);
  });

  it('trabalho: maior tarefa, tipo mais comum e piso quando a leitura foi cortada', () => {
    expect(destaquesDoTrabalho(TRABALHO)).toEqual([
      { valor: '1.234,5h', rotulo: 'de trabalho lançadas', detalhe: 'a maior: VD-2, com 30,5h' },
      { valor: '3', rotulo: 'tarefas trabalhadas', detalhe: 'o tipo mais comum: Bug (2)' },
    ]);
    expect(destaquesDoTrabalho({ ...TRABALHO, truncado: true })[0].valor).toBe('pelo menos 1.234,5h');
    expect(destaquesDoTrabalho({ ...TRABALHO, itens: [] })).toEqual([]);
  });
});

describe('janela', () => {
  it('abre sozinha na primeira vez e marca como vista', async () => {
    abrir();
    expect(await screen.findByText('Obrigado por 2026, Ana')).toBeTruthy();
    expect(api.put).toHaveBeenCalledWith('retrospectiva-ano-vista', 2026);
    expect(await screen.findByText('1.234,5h')).toBeTruthy();
    expect(api.numeros).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['já vista', () => api.get.mockResolvedValue(2026)],
    ['sem números', () => api.numeros.mockResolvedValue(ZERO)],
    ['servidor fora', () => api.get.mockRejectedValue(new Error('x'))],
    ['enfeites desligados', () => localStorage.setItem('enfeites-epoca', 'off')],
  ])('não abre sozinha: %s', async (_n, preparar) => {
    preparar();
    abrir();
    await respira();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('pelo botão: Jira sem conexão mostra o motivo e não esconde os rituais', async () => {
    api.get.mockResolvedValue(2026);
    api.list.mockRejectedValue(new Error('Configure seu Token de Acesso do Jira em Conexão Jira.'));
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Seu 2026' }));
    expect(await screen.findByText(/Configure seu Token/)).toBeTruthy();
    expect(screen.getByText('tarefas votadas no Poker')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /2027/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('pelo link do aviso: abre na hora, conta como vista e ao fechar limpa o endereço', async () => {
    rota.busca = 'retrospectiva=2026';
    abrir();
    expect(await screen.findByText('Obrigado por 2026, Ana')).toBeTruthy();
    expect(api.put).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Que venha 2027' }));
    expect(rota.replace).toHaveBeenCalledWith('/', { scroll: false });
    expect(safeHref('/?retrospectiva=2026')).toBe('/?retrospectiva=2026');
  });

  it('fora do período só o link abre, e ano inválido não abre nada', async () => {
    vi.setSystemTime(new Date('2027-02-10T12:00:00-03:00'));
    abrir();
    await respira();
    expect(screen.queryByText('Seu 2026')).toBeNull();
    cleanup();
    rota.busca = 'retrospectiva=2026';
    abrir();
    expect(await screen.findByText('Obrigado por 2026, Ana')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Feliz 2027' })).toBeTruthy();
    expect(api.put).not.toHaveBeenCalled();
    cleanup();
    for (const ruim of ['retrospectiva=2031', 'retrospectiva=abc', 'retrospectiva=1']) {
      rota.busca = ruim;
      abrir();
      expect(screen.queryByRole('dialog')).toBeNull();
      cleanup();
    }
  });

  it('sem número nenhum diz isso, em vez de mostrar zeros', async () => {
    api.numeros.mockResolvedValue(ZERO);
    api.list.mockResolvedValue({ ...TRABALHO, itens: [] });
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Seu 2026' }));
    expect(await screen.findByText(/Ainda não há números seus de 2026/)).toBeTruthy();
  });
});
