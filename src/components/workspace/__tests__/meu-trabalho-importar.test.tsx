import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  list: vi.fn(), saveNote: vi.fn(), createManual: vi.fn(), updateManual: vi.fn(), deleteManual: vi.fn(),
  checkImport: vi.fn(), findIssue: vi.fn(), applyImport: vi.fn(),
}));
vi.mock('../meu-trabalho-api', () => ({
  meuTrabalhoApi: Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, (...a: unknown[]) => fn(...a)])),
}));

import { MeuTrabalho } from '../MeuTrabalho';
import { ImportarPlanilhaDialog } from '../ImportarPlanilhaDialog';
import { buildApply, importSummary, type ImportCheck, type ImportFound, type WorkItem, type WorkResult } from '@/lib/meu-trabalho';

const found = (o: Partial<ImportFound>): ImportFound => ({
  chave: 'VD-1', titulo: 'T', tipo: 'Bug', stack: '', observacao: '', stackAtual: '', observacaoAtual: '', linhas: [2], ...o,
});

const CHECK: ImportCheck = {
  arquivo: 'Planilha.xlsx',
  colunas: { chave: 'TAREFA', observacao: 'Observação', stack: 'Tipo 2', ano: 'Column 8', mes: 'Mês' },
  linhasLidas: 5,
  linhasSemDados: 1,
  achadas: [
    found({ chave: 'VD-1', observacao: 'da planilha', stack: 'Java' }),
    found({ chave: 'VD-2', observacao: 'outra', observacaoAtual: 'minha' }),
    found({ chave: 'VD-3', observacao: 'igual', observacaoAtual: 'igual' }),
  ],
  naoAchadas: [
    { id: 'L4:ZZ-1', linha: 4, texto: 'ZZ-1', chave: 'ZZ-1', motivo: 'Não existe no Jira ou você não tem acesso', stack: 'Banco', observacao: 'Reforma', data: '2026-01-01' },
    { id: 'L5', linha: 5, texto: '', chave: '', motivo: 'Linha sem número de issue', stack: '', observacao: 'Reunião com cliente', data: '2026-11-01' },
  ],
  stacksNaoReconhecidas: [],
  jiraIndisponivel: false,
};

beforeEach(() => Object.values(api).forEach((f) => f.mockReset()));

describe('importar planilha: regras', () => {
  it('resumo separa novas, iguais e as que já têm outra observação', () => {
    expect(importSummary(CHECK.achadas, false)).toEqual({ novas: 1, completar: 0, conflito: 1, iguais: 1 });
    expect(importSummary(CHECK.achadas, true)).toEqual({ novas: 1, completar: 1, conflito: 0, iguais: 1 });
  });

  it('pedido leva achadas, vinculadas (com a observação da linha) e as viradas trabalho fora do Jira', () => {
    const body = buildApply(CHECK, {
      'L4:ZZ-1': { kind: 'link', chave: 'VD-9', titulo: 'Certa' },
      L5: { kind: 'manual' },
    }, false);
    expect(body.itens).toContainEqual({ chave: 'VD-9', stack: 'Banco', observacao: 'Reforma' });
    expect(body.itens).toHaveLength(4);
    expect(body.manuais).toEqual([{ titulo: 'Reunião com cliente', data: '2026-11-01', stack: '', observacao: 'Reunião com cliente' }]);
    expect(body.substituir).toBe(false);
  });
});

describe('importar planilha: modal', () => {
  function upload() {
    const input = screen.getByLabelText('Planilha (.xlsx ou .csv)') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'Planilha.xlsx')] } });
  }

  it('mostra encontradas e não encontradas, vincula uma, cria outra como trabalho fora do Jira e importa', async () => {
    api.checkImport.mockResolvedValue(CHECK);
    api.findIssue.mockResolvedValue({ chave: 'VD-9', titulo: 'Issue certa', tipo: 'Bug' });
    api.applyImport.mockResolvedValue({ notasNovas: 2, notasAtualizadas: 0, mantidas: 2, manuaisCriados: 1 });
    const onImported = vi.fn();
    render(<ImportarPlanilhaDialog open onOpenChange={() => {}} onImported={onImported} />);
    upload();
    expect(await screen.findByText('3 issues encontradas no Jira')).toBeTruthy();
    expect(screen.getByText('2 não encontradas')).toBeTruthy();
    expect(screen.getByText(/já tem outra anotação sua/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Vincular linha 4 a uma issue'), { target: { value: 'vd-9' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Vincular' })[0]);
    expect(await screen.findByText('Vinculada a VD-9')).toBeTruthy();
    expect(api.findIssue).toHaveBeenCalledWith('VD-9');

    const linha5 = screen.getByText('Linha 5').closest('li') as HTMLElement;
    fireEvent.click(within(linha5).getByRole('button', { name: 'Criar como trabalho fora do Jira' }));
    expect(within(linha5).getByText('Vira trabalho fora do Jira')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Importar 3' }));
    await waitFor(() => expect(api.applyImport).toHaveBeenCalled());
    const body = api.applyImport.mock.calls[0][0];
    expect(body.manuais).toHaveLength(1);
    expect(body.itens.map((i: { chave: string }) => i.chave)).toContain('VD-9');
    expect(await screen.findByText('Importação concluída')).toBeTruthy();
    expect(onImported).toHaveBeenCalled();
  });

  it('vincular a uma issue que não existe mostra o erro e não marca a linha', async () => {
    api.checkImport.mockResolvedValue(CHECK);
    api.findIssue.mockRejectedValue(new Error('Não achei ZZ-1 no Jira (ou você não tem acesso).'));
    render(<ImportarPlanilhaDialog open onOpenChange={() => {}} onImported={() => {}} />);
    upload();
    await screen.findByText('2 não encontradas');
    fireEvent.click(screen.getAllByRole('button', { name: 'Vincular' })[0]);
    expect(await screen.findByText('Não achei ZZ-1 no Jira (ou você não tem acesso).')).toBeTruthy();
    expect(screen.queryByText(/Vinculada a/)).toBeNull();
  });

  it('erro ao ler a planilha aparece no modal', async () => {
    api.checkImport.mockRejectedValue(new Error('Salve a planilha como .xlsx (Excel atual) ou .csv e envie de novo.'));
    render(<ImportarPlanilhaDialog open onOpenChange={() => {}} onImported={() => {}} />);
    upload();
    expect(await screen.findByText(/Salve a planilha como .xlsx/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Importar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('botão do rodapé: "Importar" sem planilha, "Conferindo…" enquanto lê, nunca "Nada a importar" antes da conferência', async () => {
    let resolve: (c: ImportCheck) => void = () => {};
    api.checkImport.mockReturnValue(new Promise<ImportCheck>((r) => { resolve = r; }));
    render(<ImportarPlanilhaDialog open onOpenChange={() => {}} onImported={() => {}} />);
    expect((screen.getByRole('button', { name: 'Importar' }) as HTMLButtonElement).disabled).toBe(true);
    upload();
    expect((await screen.findByRole('button', { name: 'Conferindo…' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Nada a importar' })).toBeNull();
    resolve(CHECK);
    expect(await screen.findByRole('button', { name: /^Importar \d+$/ })).toBeTruthy();
  });
});

describe('trabalho fora do Jira na lista', () => {
  const manual: WorkItem = { chave: 'MEU-3', titulo: 'Reunião com cliente', tipo: 'Fora do Jira', horas: 1.5, ultimoDia: '2026-12-16', stack: '', observacao: '', manual: true };
  const data = (itens: WorkItem[]): WorkResult => ({ de: '2026-12-04', ate: '2026-12-17', horasTotais: 1.5, truncado: false, jiraUrl: 'https://jira.exemplo.com', itens });

  it('aparece sem link para o Jira e a stack grava pelo trabalho, não pela nota de issue', async () => {
    api.list.mockResolvedValue(data([manual]));
    api.updateManual.mockResolvedValue({ ...manual, stack: 'Java' });
    render(<MeuTrabalho />);
    expect(await screen.findByRole('button', { name: 'Editar MEU-3' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'MEU-3' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Stack de MEU-3'), { target: { value: 'Java' } });
    await waitFor(() => expect(api.updateManual).toHaveBeenCalledWith('MEU-3', {
      titulo: 'Reunião com cliente', data: '2026-12-16', horas: 1.5, stack: 'Java', observacao: '',
    }));
    expect(api.saveNote).not.toHaveBeenCalled();
  });

  it('subtarefa mostra a principal e a anotação herdada; a busca acha pela principal; mudar grava só na subtarefa', async () => {
    const sub: WorkItem = {
      chave: 'VD-11', titulo: 'Codificação', tipo: 'Codificação (Sub-tarefa)', horas: 2, ultimoDia: '2026-12-16',
      stack: 'Banco', observacao: 'lote vazio na venda', principal: 'VD-10', principalTitulo: 'Venda com lote', herdadaDe: 'VD-10',
    };
    api.list.mockResolvedValue(data([sub, manual]));
    api.saveNote.mockResolvedValue({ chave: 'VD-11', stack: 'Java', observacao: 'lote vazio na venda' });
    render(<MeuTrabalho />);
    const link = await screen.findByRole('link', { name: 'VD-10' });
    expect(link.getAttribute('href')).toBe('https://jira.exemplo.com/browse/VD-10');
    expect(screen.getByText(/Venda com lote/)).toBeTruthy();
    expect(screen.getByText('Da anotação de VD-10. Ao mudar aqui, fica só nesta subtarefa.')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Número, nome, stack ou observação'), { target: { value: 'VD-10' } });
    expect(screen.getByLabelText('Stack de VD-11')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Editar MEU-3' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Stack de VD-11'), { target: { value: 'Java' } });
    await waitFor(() => expect(api.saveNote).toHaveBeenCalledWith('VD-11', { stack: 'Java', observacao: 'lote vazio na venda' }));
    await waitFor(() => expect(screen.queryByText(/Da anotação de VD-10/)).toBeNull());
  });

  it('adicionar trabalho fora do Jira cria e recarrega a lista', async () => {
    api.list.mockResolvedValue(data([]));
    api.createManual.mockResolvedValue(manual);
    render(<MeuTrabalho />);
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar trabalho fora do Jira' }));
    fireEvent.change(await screen.findByLabelText('O que foi feito'), { target: { value: 'Reunião com cliente' } });
    fireEvent.change(screen.getByLabelText('Horas'), { target: { value: '1,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.createManual).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Reunião com cliente', horas: 1.5 })));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('excluir pede confirmação', async () => {
    api.list.mockResolvedValue(data([manual]));
    api.deleteManual.mockResolvedValue(undefined);
    render(<MeuTrabalho />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar MEU-3' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    expect(api.deleteManual).not.toHaveBeenCalled();
    expect(screen.getByText('Excluir MEU-3?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(api.deleteManual).toHaveBeenCalledWith('MEU-3'));
  });
});
