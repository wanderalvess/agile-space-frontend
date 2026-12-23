import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { list, saveNote } = vi.hoisted(() => ({ list: vi.fn(), saveNote: vi.fn() }));
vi.mock('../meu-trabalho-api', () => ({ meuTrabalhoApi: { list: (...a: unknown[]) => list(...a), saveNote: (...a: unknown[]) => saveNote(...a) } }));

import { MeuTrabalho } from '../MeuTrabalho';
import type { WorkItem, WorkResult } from '@/lib/meu-trabalho';

const item = (o: Partial<WorkItem>): WorkItem => ({ chave: 'VD-1', titulo: 'T', tipo: 'Tarefa', horas: 1, ultimoDia: '2026-12-16', stack: '', observacao: '', ...o });
const data = (itens: WorkItem[]): WorkResult => ({ de: '2026-12-01', ate: '2026-12-17', horasTotais: 1, truncado: false, jiraUrl: '', itens });

beforeEach(() => { list.mockReset(); saveNote.mockReset(); });

describe('Meu trabalho: correções da revisão', () => {
  it('sair da observação e trocar a stack grava em fila, com os dois valores novos no fim', async () => {
    list.mockResolvedValue(data([item({ chave: 'VD-9' })]));
    let release!: () => void;
    saveNote.mockImplementationOnce(() => new Promise((r) => { release = () => r({ chave: 'VD-9', stack: '', observacao: 'nota' }); }))
      .mockImplementation(async (_k: string, b: { stack: string; observacao: string }) => ({ chave: 'VD-9', ...b }));
    render(<MeuTrabalho />);
    const obs = await screen.findByLabelText('Observação de VD-9');
    fireEvent.change(obs, { target: { value: 'nota' } });
    fireEvent.blur(obs);
    await waitFor(() => expect(saveNote).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Stack de VD-9'), { target: { value: 'Java' } });
    await new Promise((r) => setTimeout(r, 20));
    expect(saveNote).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(saveNote).toHaveBeenCalledTimes(2));
    expect(saveNote).toHaveBeenLastCalledWith('VD-9', { stack: 'Java', observacao: 'nota' });
    await waitFor(() => expect((screen.getByLabelText('Stack de VD-9') as HTMLSelectElement).value).toBe('Java'));
  });

  it('um tipo que sumiu do período novo deixa de filtrar', async () => {
    list.mockResolvedValueOnce(data([item({ chave: 'VD-1', tipo: 'Bug' }), item({ chave: 'VD-2', tipo: 'Tarefa' })]))
      .mockResolvedValueOnce(data([item({ chave: 'VD-3', tipo: 'Tarefa' })]));
    render(<MeuTrabalho />);
    await screen.findByText('VD-1');
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'Bug' } });
    expect(screen.queryByText('VD-2')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    fireEvent.click(screen.getByRole('button', { name: '30 dias' }));
    expect(await screen.findByText('VD-3')).toBeTruthy();
  });
});
