import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'SQ' }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/squad/configuracoes/datas' }));
const getFields = vi.fn();
const saveFields = vi.fn();
vi.mock('@/lib/cronograma/date-fields-client', async (orig) => ({
  ...(await orig<typeof import('@/lib/cronograma/date-fields-client')>()),
  getJiraDateFields: (...a: unknown[]) => getFields(...a),
  saveJiraDateFields: (...a: unknown[]) => saveFields(...a),
}));
const list = vi.fn();
const add = vi.fn();
const remove = vi.fn();
vi.mock('@/lib/squad-holidays/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/squad-holidays/api')>()),
  listSquadHolidays: (...a: unknown[]) => list(...a),
  addSquadHoliday: (...a: unknown[]) => add(...a),
  removeSquadHoliday: (...a: unknown[]) => remove(...a),
}));

import { HolidaysCard, JiraDateFieldsCard } from '../DatesSettings';

const fieldsData = {
  startFieldId: null, endFieldId: null, startFieldName: 'Data de início', endFieldName: 'Data limite', autoDetected: true,
  candidates: { start: [{ id: 'cf_1', name: 'Data de início' }], end: [{ id: 'duedate', name: 'Data limite' }] },
  sample: { total: 10, startFilled: 4, endFilled: 9 }, warning: null,
};

beforeEach(() => {
  // O Checkbox do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  list.mockResolvedValue([
    { id: 'a', day: '2020-12-25', label: 'Natal', recurring: true },
    { id: 'b', day: '2026-12-14', label: null, recurring: false },
  ]);
  add.mockResolvedValue({});
  remove.mockResolvedValue(undefined);
  getFields.mockResolvedValue({ available: true, data: fieldsData });
  saveFields.mockResolvedValue(null);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('HolidaysCard', () => {
  it('lista dia/mês do recorrente e a data completa do pontual', async () => {
    render(<HolidaysCard squadId="SQ" canEdit />);
    await waitFor(() => expect(screen.getByText('25/12')).toBeTruthy());
    expect(screen.getByText('14/12/2026')).toBeTruthy();
    expect(screen.getByText('Sem nome')).toBeTruthy();
  });

  it('cadastra com nome e recorrência e recarrega a lista', async () => {
    render(<HolidaysCard squadId="SQ" canEdit />);
    await waitFor(() => screen.getByText('25/12'));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar feriado' }));
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2026-11-02' } });
    fireEvent.change(screen.getByLabelText('Nome (opcional)'), { target: { value: ' Finados ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));
    await waitFor(() => expect(add).toHaveBeenCalledWith('SQ', { day: '2026-11-02', label: 'Finados', recurring: true }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it('sem a data mostra aviso e não chama o servidor', async () => {
    render(<HolidaysCard squadId="SQ" canEdit />);
    await waitFor(() => screen.getByText('25/12'));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar feriado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));
    expect(screen.getByRole('alert').textContent).toContain('Informe a data');
    expect(add).not.toHaveBeenCalled();
  });

  it('remove pelo botão da linha', async () => {
    render(<HolidaysCard squadId="SQ" canEdit />);
    await waitFor(() => screen.getByText('25/12'));
    fireEvent.click(screen.getByRole('button', { name: 'Remover o feriado 25/12 Natal' }));
    expect(remove).not.toHaveBeenCalled(); // pede confirmação: o feriado vale para a squad inteira
    fireEvent.click(screen.getByRole('button', { name: 'Remover feriado' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('SQ', 'a'));
  });

  it('falha ao ler não vira "nenhum feriado cadastrado"', async () => {
    list.mockRejectedValue(new Error('rede'));
    render(<HolidaysCard squadId="SQ" canEdit />);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os feriados');
    expect(screen.queryByText(/Nenhum feriado cadastrado/)).toBeNull();
  });

  it('erro do servidor aparece na tela', async () => {
    const { SquadHolidayError } = await import('@/lib/squad-holidays/api');
    add.mockRejectedValue(new SquadHolidayError(403, 'Só a liderança da squad pode alterar os feriados.'));
    render(<HolidaysCard squadId="SQ" canEdit />);
    await waitFor(() => screen.getByText('25/12'));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar feriado' }));
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2026-11-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('liderança'));
  });

  it('quem só lê não vê os botões de alterar', async () => {
    render(<HolidaysCard squadId="SQ" canEdit={false} />);
    await waitFor(() => screen.getByText('25/12'));
    expect(screen.queryByRole('button', { name: 'Adicionar feriado' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Remover/ })).toBeNull();
  });
});

describe('JiraDateFieldsCard', () => {
  it('automático grava nulos; desmarcar permite escolher o campo', async () => {
    render(<JiraDateFieldsCard squadId="SQ" canEdit />);
    await waitFor(() => screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(saveFields).toHaveBeenCalledWith('SQ', { startFieldId: null, endFieldId: null }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Deixar o portal escolher pelo nome' }));
    fireEvent.change(screen.getByLabelText('Campo de início da fase'), { target: { value: 'cf_1' } });
    fireEvent.change(screen.getByLabelText('Campo de fim da fase'), { target: { value: 'duedate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(saveFields).toHaveBeenLastCalledWith('SQ', { startFieldId: 'cf_1', endFieldId: 'duedate' }));
  });

  it('recurso indisponível não quebra o cartão', async () => {
    getFields.mockResolvedValue({ available: false, reason: 'not-found' });
    render(<JiraDateFieldsCard squadId="SQ" canEdit />);
    await waitFor(() => expect(screen.getByText(/ainda não está disponível/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  });
});
