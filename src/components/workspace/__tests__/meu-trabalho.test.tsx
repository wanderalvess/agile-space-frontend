import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { list, saveNote } = vi.hoisted(() => ({ list: vi.fn(), saveNote: vi.fn() }));
const openProfile = vi.hoisted(() => vi.fn());
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => openProfile }));
vi.mock('../meu-trabalho-api', () => ({ meuTrabalhoApi: { list: (...a: unknown[]) => list(...a), saveNote: (...a: unknown[]) => saveNote(...a) } }));

import { MeuTrabalho } from '../MeuTrabalho';
import { filterItems, presetRange, validRange, type WorkItem, type WorkResult } from '@/lib/meu-trabalho';

const item = (o: Partial<WorkItem>): WorkItem => ({ chave: 'VD-1', titulo: 'Título', tipo: 'Tarefa', horas: 1, ultimoDia: '2026-12-16', stack: '', observacao: '', ...o });
const data = (itens: WorkItem[]): WorkResult => ({ de: '2026-12-04', ate: '2026-12-17', horasTotais: 10, truncado: false, jiraUrl: 'https://jira.exemplo.com', itens });
const SAMPLE = [
  item({ chave: 'VD-2044', titulo: 'Erro ao gerar boleto', tipo: 'Bug', horas: 3.5 }),
  item({ chave: 'VD-2041', titulo: 'Cálculo de comissão', tipo: 'História', horas: 6, stack: 'Java', observacao: 'Ajuste da faixa' }),
  item({ chave: 'VD-2038', titulo: 'Carga de clientes', tipo: 'Tarefa', horas: 4, stack: 'Banco' }),
];

beforeEach(() => { list.mockReset(); saveNote.mockReset(); });

describe('Meu trabalho no Jira', () => {
  it('pede os últimos 14 dias por padrão e mostra issue, tipo, horas e totais', async () => {
    list.mockResolvedValue(data(SAMPLE));
    render(<MeuTrabalho />);
    expect(await screen.findByText('VD-2044')).toBeTruthy();
    const r = presetRange(14);
    expect(list).toHaveBeenCalledWith(r.de, r.ate);
    expect(screen.getByText('3,5 h')).toBeTruthy();
    expect(screen.getByText('Total: 13,5 h')).toBeTruthy();
    expect((screen.getByRole('link', { name: 'VD-2044' }) as HTMLAnchorElement).href).toBe('https://jira.exemplo.com/browse/VD-2044');
  });

  it('trocar o período pede de novo ao servidor', async () => {
    list.mockResolvedValue(data(SAMPLE));
    render(<MeuTrabalho />);
    await screen.findByText('VD-2044');
    fireEvent.click(screen.getByRole('button', { name: '30 dias' }));
    const r = presetRange(30);
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(r.de, r.ate));
  });

  it('a busca acha por stack e por observação', async () => {
    list.mockResolvedValue(data(SAMPLE));
    render(<MeuTrabalho />);
    await screen.findByText('VD-2044');
    fireEvent.change(screen.getByPlaceholderText('Número, nome, stack ou observação'), { target: { value: 'faixa' } });
    expect(screen.queryByText('VD-2044')).toBeNull();
    expect(screen.getByText('VD-2041')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Número, nome, stack ou observação'), { target: { value: 'banco' } });
    expect(screen.getByText('VD-2038')).toBeTruthy();
    expect(screen.queryByText('VD-2041')).toBeNull();
  });

  it('escolher a stack grava na hora e atualiza a linha', async () => {
    list.mockResolvedValue(data(SAMPLE));
    saveNote.mockResolvedValue({ chave: 'VD-2044', stack: 'Delphi', observacao: '' });
    render(<MeuTrabalho />);
    await screen.findByText('VD-2044');
    fireEvent.change(screen.getByLabelText('Stack de VD-2044'), { target: { value: 'Delphi' } });
    await waitFor(() => expect(saveNote).toHaveBeenCalledWith('VD-2044', { stack: 'Delphi', observacao: '' }));
    await waitFor(() => expect((screen.getByLabelText('Stack de VD-2044') as HTMLSelectElement).value).toBe('Delphi'));
  });

  it('a observação grava ao sair do campo e mantém a stack', async () => {
    list.mockResolvedValue(data(SAMPLE));
    saveNote.mockResolvedValue({ chave: 'VD-2041', stack: 'Java', observacao: 'Nova nota' });
    render(<MeuTrabalho />);
    await screen.findByText('VD-2041');
    const campo = screen.getByLabelText('Observação de VD-2041');
    fireEvent.change(campo, { target: { value: 'Nova nota' } });
    expect(saveNote).not.toHaveBeenCalled();
    fireEvent.blur(campo);
    await waitFor(() => expect(saveNote).toHaveBeenCalledWith('VD-2041', { stack: 'Java', observacao: 'Nova nota' }));
  });

  it('erro ao salvar aparece na linha; erro ao ler oferece tentar de novo', async () => {
    list.mockResolvedValueOnce(data(SAMPLE));
    saveNote.mockRejectedValue(new Error('A observação pode ter até 500 caracteres.'));
    render(<MeuTrabalho />);
    await screen.findByText('VD-2044');
    fireEvent.change(screen.getByLabelText('Stack de VD-2044'), { target: { value: 'Java' } });
    expect((await screen.findByRole('alert')).textContent).toContain('500 caracteres');
  });

  it('falha ao carregar mostra a mensagem do servidor e tenta de novo', async () => {
    list.mockRejectedValueOnce(new Error('Conecte o seu Jira em Meu perfil › Jira para ver o seu trabalho.')).mockResolvedValueOnce(data(SAMPLE));
    render(<MeuTrabalho />);
    expect((await screen.findByRole('alert')).textContent).toContain('Conecte o seu Jira');
    fireEvent.click(screen.getByRole('button', { name: 'Conectar o meu Jira' }));
    expect(openProfile).toHaveBeenCalledWith('jira');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('VD-2044')).toBeTruthy();
  });

  it('período sem horas explica e não mostra tabela', async () => {
    list.mockResolvedValue(data([]));
    render(<MeuTrabalho />);
    expect(await screen.findByText('Nenhuma hora lançada neste período')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('regras do período e dos filtros', () => {
  it('últimos N dias conta hoje', () => {
    expect(presetRange(14, new Date(2026, 11, 17))).toEqual({ de: '2026-12-04', ate: '2026-12-17' });
    expect(presetRange(7, new Date(2026, 0, 3))).toEqual({ de: '2025-12-28', ate: '2026-01-03' });
  });

  it('valida o período personalizado', () => {
    expect(validRange('2026-12-01', '2026-12-17')).toBeNull();
    expect(validRange('2026-12-17', '2026-12-01')).toContain('antes da inicial');
    expect(validRange('2025-01-01', '2026-12-17')).toContain('um ano');
    expect(validRange('', '2026-12-17')).toContain('duas datas');
  });

  it('filtra por tipo, stack, sem stack e sem observação, ignorando acentos', () => {
    const base = { query: '', tipo: '', stack: '', onlyNoNote: false };
    expect(filterItems(SAMPLE, { ...base, tipo: 'Bug' }).map((i) => i.chave)).toEqual(['VD-2044']);
    expect(filterItems(SAMPLE, { ...base, stack: '__none' }).map((i) => i.chave)).toEqual(['VD-2044']);
    expect(filterItems(SAMPLE, { ...base, stack: 'Java' }).map((i) => i.chave)).toEqual(['VD-2041']);
    expect(filterItems(SAMPLE, { ...base, onlyNoNote: true }).map((i) => i.chave)).toEqual(['VD-2044', 'VD-2038']);
    expect(filterItems(SAMPLE, { ...base, query: 'calculo de comissao' }).map((i) => i.chave)).toEqual(['VD-2041']);
  });
});
