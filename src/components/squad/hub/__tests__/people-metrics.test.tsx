import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CockpitData, CockpitPessoa } from '@/lib/squad-cockpit';
import type { SquadIssueSnapshot } from '@/lib/types';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/app/squad/cockpit-api', () => ({ cockpitApi: { get: (...a: unknown[]) => get(...a) } }));
let issues: SquadIssueSnapshot[] = [];
vi.mock('@/store/useSquadStore', () => ({
  useSquadStore: (sel: (s: unknown) => unknown) => sel({ activeSquadId: 'SQ', issuesSnapshot: issues }),
}));

import { PeopleMetrics, filterPeople, itemsOf, readUntil } from '../PeopleMetrics';

const p = (o: Partial<CockpitPessoa>): CockpitPessoa => ({
  nome: 'X', papel: 'Developer', horasLancadas: 10, horasEsperadas: 20, cargaPercentual: 80, emAndamento: 1, sinal: null,
  contaId: 'x', itensConcluidos: 2, itensAFazer: 1, horasEstimadas: 30, horasRestantes: 12, ...o,
});
const PEOPLE = [
  p({ nome: 'Wanderson Alves Santos', contaId: 'wanderson.alves', papel: 'Developer', cargaPercentual: 130, sinal: 'carga alta' }),
  p({ nome: 'Bruna Brito', contaId: 'bruna', papel: 'QA' }),
  p({ nome: 'Ana Lima', contaId: 'ana', papel: 'Developer' }),
  p({ nome: 'Paulo PO', contaId: 'paulo', papel: 'Product Owner' }),
];
const cockpit = (over: Partial<CockpitData> = {}): CockpitData => ({
  squadId: 'SQ', sprintId: '10', sprintNome: 'S10', diaUtilAtual: 4, diasUteisTotal: 10, lideranca: true,
  saude: { estado: 'ok', titulo: '', diagnostico: [], acoes: [] }, criterios: [], pessoas: PEOPLE, ...over,
});
const issue = (o: Partial<SquadIssueSnapshot>) => ({ jiraKey: 'K-1', title: 'T', sprintId: '10', statusCategory: 'indeterminate', remainingSec: 3600, ...o }) as SquadIssueSnapshot;

beforeEach(() => { get.mockReset(); issues = []; });

describe('Como está cada pessoa?', () => {
  it('filtra por papel e ordena pelo nome', () => {
    expect(filterPeople(PEOPLE, 'todos').map((x) => x.nome)).toEqual(['Ana Lima', 'Bruna Brito', 'Paulo PO', 'Wanderson Alves Santos']);
    expect(filterPeople(PEOPLE, 'dev').map((x) => x.contaId)).toEqual(['ana', 'wanderson.alves']);
    expect(filterPeople(PEOPLE, 'qa').map((x) => x.contaId)).toEqual(['bruna']);
    expect(filterPeople(PEOPLE, 'outros').map((x) => x.contaId)).toEqual(['paulo']);
  });

  it('acha os itens da pessoa pela chave do roster ou, em dado antigo, pelo nome; só da sprint ativa', () => {
    const list = [
      issue({ jiraKey: 'K-1', assigneeId: 'wanderson.alves' }),
      issue({ jiraKey: 'K-2', assigneeId: 'JIRAUSER98908', assigneeName: 'Wanderson Alves Santos' }),
      issue({ jiraKey: 'K-3', assigneeId: 'wanderson.alves', sprintId: '9' }),
      issue({ jiraKey: 'K-4', assigneeId: 'ana' }),
    ];
    expect(itemsOf(PEOPLE[0], list, '10').map((i) => i.jiraKey)).toEqual(['K-1', 'K-2']);
  });

  it('mostra a tabela, o resumo e abre os itens ao clicar na pessoa', async () => {
    get.mockResolvedValue(cockpit());
    issues = [issue({ jiraKey: 'DDW-1', assigneeId: 'wanderson.alves', title: 'Ajuste do lote' })];
    render(<PeopleMetrics squadId="SQ" jiraDomain="jira.x.com" />);
    expect(await screen.findByText('Wanderson Alves Santos')).toBeTruthy();
    expect(screen.getByText(/1 acima de 120% de carga/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'QA' }));
    expect(screen.queryByText('Wanderson Alves Santos')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    fireEvent.click(screen.getByRole('button', { name: /Wanderson Alves Santos/ }));
    const link = screen.getByRole('link', { name: /DDW-1/ }) as HTMLAnchorElement;
    expect(link.href).toBe('https://jira.x.com/browse/DDW-1');
    expect(screen.getByText('Ajuste do lote')).toBeTruthy();
    const row = screen.getByRole('row', { name: /Bruna Brito/ });
    expect(within(row).getByText('12 h')).toBeTruthy();
  });

  it('quem não é da liderança vê o recado e não a tabela', async () => {
    get.mockResolvedValue(cockpit({ lideranca: false, pessoas: [] }));
    render(<PeopleMetrics squadId="SQ" />);
    expect(await screen.findByText(/Só a liderança da squad vê a visão pessoa a pessoa/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('até quando as horas foram lidas', () => {
  const horas = (detalhe: string) => ({ criterios: [{ id: 'horas', detalhe }] }) as unknown as CockpitData;
  it('repete o período do servidor e não inventa um', () => {
    expect(readUntil(horas('24 de 24 h esperadas até 10/12, já sem folgas e feriados.'))).toBe(' até 10/12');
    expect(readUntil(horas('6 de 12 h esperadas de 09/12 a 10/12, já sem folgas e feriados.'))).toBe(' de 09/12 a 10/12');
    expect(readUntil({ criterios: [] })).toBe('');
  });
});
