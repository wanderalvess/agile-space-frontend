import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get, proxima } = vi.hoisted(() => ({ get: vi.fn(), proxima: vi.fn() }));
vi.mock('@/app/squad/cockpit-api', () => ({
  cockpitApi: { get: (...a: unknown[]) => get(...a) },
  proximaSprintApi: { get: (...a: unknown[]) => proxima(...a) },
}));

import { RoleMetrics } from '../RoleMetrics';

const cockpit = {
  squadId: 'S', sprintId: '1', sprintNome: 'S1', diaUtilAtual: 3, diasUteisTotal: 10, lideranca: true,
  saude: { estado: 'ok', titulo: '', diagnostico: [], acoes: [] }, criterios: [],
  papeis: [{ papel: 'Developer', pessoas: 1, horasLancadas: 1, horasEsperadas: 1, aderenciaPct: 100, itensConcluidos: 0, itensEmAndamento: 0, itensAFazer: 0, horasEstimadas: 1, horasRestantes: 1, cargaPercentual: 10 }],
  pessoas: [],
};

const next = {
  encontrada: true,
  sprint: { id: '77', nome: 'Sprint 15', inicio: '2026-12-21', fim: '2027-01-01', objetivo: null },
  horasTotais: 28, itensTotais: 5, itensSemEstimativa: 1, itensSemResponsavel: 0, truncado: false, itens: [],
  capacidadeH: 36, cargaPct: 77.8, diasUteis: 10,
  papeis: [
    { papel: 'Developer', pessoas: 2, horas: 20, itens: 3, semEstimativa: 1, capacidadeH: 24, cargaPct: 83.3, detalhe: [{ nome: 'Ana', horas: 14, itens: 2, capacidadeH: 12, cargaPct: 116.7, sinal: 'acima da capacidade' }, { nome: 'Bruno', horas: 6, itens: 1, capacidadeH: 12, cargaPct: 50, sinal: 'folga' }] },
    { papel: 'QA', pessoas: 1, horas: 8, itens: 2, semEstimativa: 0, capacidadeH: 12, cargaPct: 66.7, detalhe: [{ nome: 'Carla', horas: 8, itens: 2, capacidadeH: 12, cargaPct: 66.7, sinal: null }] },
  ],
};

beforeEach(() => { get.mockReset(); proxima.mockReset(); get.mockResolvedValue(cockpit); });

async function openNext(id: string) {
  render(<RoleMetrics squadId={id} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Próxima sprint' }));
}

describe('próxima sprint por papel', () => {
  it('só busca no Jira quando a pessoa troca para a próxima sprint', async () => {
    render(<RoleMetrics squadId="S-prox-0" />);
    await screen.findByRole('button', { name: 'Próxima sprint' });
    expect(proxima).not.toHaveBeenCalled();
  });

  it('mostra nome, período, total e horas por papel; escolher o papel lista as pessoas', async () => {
    proxima.mockResolvedValue(next);
    await openNext('S-prox-1');
    expect(await screen.findByText('Sprint 15')).toBeTruthy();
    expect(screen.getByText(/21\/12 a 01\/01/)).toBeTruthy();
    expect(screen.getByText(/Capacidade do time: 36 h/)).toBeTruthy();
    expect(screen.getByText(/78% ocupada · cabe, sobram 8 h/)).toBeTruthy();
    expect(screen.getByText(/83% da capacidade · cabe, sobram 4 h/)).toBeTruthy();
    expect(screen.getAllByText(/1 sem estimativa/)).toHaveLength(2);
    expect(screen.queryByText('Ana')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Developer/ }));
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('14 h')).toBeTruthy();
    expect(screen.getByText('117%')).toBeTruthy();
    expect(screen.getByText('acima da capacidade')).toBeTruthy();
    expect(screen.getByText('folga')).toBeTruthy();
    expect(screen.queryByText('Carla')).toBeNull();
  });

  it('sem próxima sprint no Jira explica o que fazer', async () => {
    proxima.mockResolvedValue({ ...next, encontrada: false, sprint: null, papeis: [] });
    await openNext('S-prox-2');
    expect(await screen.findByText(/não tem uma próxima sprint criada no Jira/)).toBeTruthy();
  });

  it('mostra a mensagem do servidor quando falta o token do Jira', async () => {
    proxima.mockRejectedValue(new Error('Configure seu Token de Acesso do Jira em Conexão Jira.'));
    await openNext('S-prox-3');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Token de Acesso do Jira/)).toBeTruthy();
  });

  it('avisa quando a sprint passa de 500 itens', async () => {
    proxima.mockResolvedValue({ ...next, truncado: true });
    await openNext('S-prox-4');
    expect(await screen.findByText(/mais de 500 itens/)).toBeTruthy();
  });

  it('quando a carga passa da capacidade o texto diz que não cabe', async () => {
    proxima.mockResolvedValue({ ...next, horasTotais: 40, cargaPct: 111.1 });
    await openNext('S-prox-5');
    expect(await screen.findByText(/111% ocupada · não cabe, passam 4 h/)).toBeTruthy();
  });

  it('sem datas na sprint avisa que a capacidade não foi calculada', async () => {
    proxima.mockResolvedValue({ ...next, capacidadeH: null, cargaPct: null, diasUteis: null });
    await openNext('S-prox-6');
    expect(await screen.findByText(/capacidade das pessoas não foi calculada/)).toBeTruthy();
  });
});
