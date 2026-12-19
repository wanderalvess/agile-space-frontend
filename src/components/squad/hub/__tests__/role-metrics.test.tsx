import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/app/squad/cockpit-api', () => ({ cockpitApi: { get: (...a: unknown[]) => get(...a) } }));

import { RoleMetrics } from '../RoleMetrics';

const base = {
  squadId: 'S', sprintId: '1', sprintNome: 'S1', diaUtilAtual: 3, diasUteisTotal: 10, lideranca: true,
  saude: { estado: 'ok', titulo: '', diagnostico: [], acoes: [] }, criterios: [],
  papeis: [
    { papel: 'Developer', pessoas: 2, horasLancadas: 30, horasEsperadas: 60, aderenciaPct: 50, itensConcluidos: 1, itensEmAndamento: 1, itensAFazer: 0, horasEstimadas: 50, horasRestantes: 40, cargaPercentual: 160 },
    { papel: 'Analista de QA', pessoas: 1, horasLancadas: 6, horasEsperadas: 30, aderenciaPct: 20, itensConcluidos: 0, itensEmAndamento: 0, itensAFazer: 1, horasEstimadas: 8, horasRestantes: 8, cargaPercentual: 30 },
  ],
  pessoas: [
    { nome: 'Ana', papel: 'Developer', horasLancadas: 30, horasEsperadas: 30, cargaPercentual: 50, emAndamento: 0, sinal: null },
    { nome: 'Rafa', papel: 'Developer', horasLancadas: 0, horasEsperadas: 30, cargaPercentual: 160, emAndamento: 1, sinal: 'sobrecarga' },
    { nome: 'Caio', papel: 'Analista de QA', horasLancadas: 6, horasEsperadas: 30, cargaPercentual: 30, emAndamento: 0, sinal: null },
  ],
};

beforeEach(() => get.mockReset());

describe('métricas por papel', () => {
  it('mostra um cartão por papel com horas, itens e carga; escolher o papel lista as pessoas dele', async () => {
    get.mockResolvedValue(base);
    render(<RoleMetrics squadId="S-papel-1" />);
    expect(await screen.findByText('Developer')).toBeTruthy();
    expect(screen.getByText('Analista de QA')).toBeTruthy();
    expect(screen.getByText('de 60 h esperadas')).toBeTruthy();
    expect(screen.queryByText('Rafa')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Developer/ }));
    expect(screen.getByText('Rafa')).toBeTruthy();
    expect(screen.getByText('sobrecarga')).toBeTruthy();
    expect(screen.queryByText('Caio')).toBeNull();
  });

  it('quem não é liderança vê o aviso e nenhum número', async () => {
    get.mockResolvedValue({ ...base, lideranca: false, papeis: [], pessoas: [] });
    render(<RoleMetrics squadId="S-papel-2" />);
    expect(await screen.findByText(/Só a liderança da squad vê as métricas por papel/)).toBeTruthy();
  });

  it('sem papéis diz "Sem dado" em vez de zerar', async () => {
    get.mockResolvedValue({ ...base, papeis: [] });
    render(<RoleMetrics squadId="S-papel-3" />);
    expect(await screen.findByText(/Sem dado/)).toBeTruthy();
  });
});
