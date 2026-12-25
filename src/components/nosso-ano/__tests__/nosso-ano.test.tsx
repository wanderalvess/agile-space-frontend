import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoriaDaSquad, MuralDaVirada as Mural } from '@/lib/nosso-ano';
import { HistoriaEmTelaCheia } from '../Historia';
import { numerosDaImagem } from '../LevarParaGrupo';
import { MinhaFrase } from '../MinhaFrase';
import { MontagemDaHistoria } from '../MontagemDaHistoria';
import { MuralDaVirada } from '../MuralDaVirada';

const api = vi.hoisted(() => ({ mural: vi.fn(), historia: vi.fn(), montar: vi.fn(), compartilhar: vi.fn(), googleChat: vi.fn(), minhaFrase: vi.fn(), reagir: vi.fn(), recado: vi.fn(), apagarRecado: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../nosso-ano-api', () => ({ nossoAnoApi: api }));
vi.mock('html-to-image', () => ({ toBlob: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'ALFA', squadName: 'Squad Alfa', roleName: '' }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams('ano=2026') }));
vi.mock('@/components/page', async (orig) => ({ ...(await orig<object>()), PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const H: HistoriaDaSquad = {
  squadId: 'ALFA', nome: 'Squad Alfa', ano: 2026, compartilhada: false, daSquad: true, podeMontar: true, aberto: true, ocultos: [], destaques: null,
  desejo: null, desejoAnterior: 'Menos fila', recados: [], minhasReacoes: [],
  numeros: { pessoas: 9, siglas: ['AF'], entregues: 12, entreguesDesde: null, estimadas: 0, consensos: 0, retros: 1, cartaoMaisVotado: null, ideias: 4 },
  frases: [
    { id: 'f1', tipo: 'OBRIGADO', texto: 'À Carla.', autor: 'Bruno', escolhida: false, minha: false },
    { id: 'f2', tipo: 'MOMENTO', texto: 'A virada.', autor: 'Ana', escolhida: false, minha: true },
  ],
};
const MURAL: Mural = {
  ano: 2026, aberto: true, ate: '2027-01-15', estrelas: 41,
  historias: [
    { squadId: 'ALFA', nome: 'Squad Alfa', desejo: 'Paz', minhasReacoes: [], recados: [] },
    { squadId: 'BETA', nome: 'Squad Beta', desejo: null, minhasReacoes: ['AMEI'], recados: [{ id: 'r1', texto: 'Que ano!', autor: 'Bia', squad: 'Alfa', podeApagar: true }] },
  ],
};

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset().mockResolvedValue(undefined));
  toast.mockReset();
  api.historia.mockResolvedValue(H);
  api.mural.mockResolvedValue(MURAL);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('história em tela cheia', () => {
  it('passa pelos cartões com dado e termina no mural', () => {
    const fechar = vi.fn();
    render(<HistoriaEmTelaCheia h={{ ...H, desejo: 'Paz' }} onFechar={fechar} />);
    fireEvent.click(screen.getByText('Começar'));
    expect(screen.getByText('tarefas entregues')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('1 retro para melhorar o jogo')).toBeTruthy();
    fireEvent.click(screen.getByText('Próximo'));
    expect(screen.getByText('Que venha 2027')).toBeTruthy();
    expect(screen.queryByText('Obrigado')).toBeNull();
    fireEvent.click(screen.getByText('Ver o Mural da Virada'));
    expect(fechar).toHaveBeenCalledTimes(1);
  });
});

describe('mural', () => {
  it('reagir acende uma estrela; falha apaga e avisa', async () => {
    render(<MuralDaVirada />);
    await screen.findByText(/Já são 41/);
    const estrelas = () => screen.getByTestId('estrelas').getAttribute('d')!.split('M').length - 1;
    fireEvent.click(screen.getByLabelText('Comemorar com Squad Alfa'));
    expect(estrelas()).toBe(42);
    expect(api.reagir).toHaveBeenCalledWith(2026, 'ALFA', 'COMEMORAR', true);
    api.reagir.mockRejectedValue(new Error('caiu'));
    fireEvent.click(screen.getByLabelText('Amei a história de Squad Beta'));
    expect(estrelas()).toBe(41);
    await waitFor(() => expect(estrelas()).toBe(42));
    expect(toast).toHaveBeenCalled();
  });
  it('recado: enviar e apagar relê o mural', async () => {
    render(<MuralDaVirada />);
    fireEvent.click(await screen.findByLabelText('Recados para Squad Beta, já tem recado'));
    fireEvent.change(screen.getByLabelText('Seu recado'), { target: { value: 'Parabéns' } });
    fireEvent.click(screen.getByText('Enviar'));
    await waitFor(() => expect(api.mural).toHaveBeenCalledTimes(2));
    expect(api.recado).toHaveBeenCalledWith(2026, 'BETA', 'Parabéns');
    fireEvent.click(screen.getByLabelText('Apagar o recado de Bia'));
    await waitFor(() => expect(api.apagarRecado).toHaveBeenCalledWith(2026, 'BETA', 'r1'));
  });
  it('quem não monta não vê "Montar a nossa"', async () => {
    api.historia.mockResolvedValue({ ...H, podeMontar: false });
    render(<MuralDaVirada />);
    await screen.findByText('Escrever a minha frase');
    expect(screen.queryByText('Montar a nossa')).toBeNull();
  });
});

describe('montagem', () => {
  it('salva a última versão antes de compartilhar', async () => {
    api.compartilhar.mockResolvedValue({ ...H, compartilhada: true });
    render(<MontagemDaHistoria />);
    fireEvent.change(await screen.findByLabelText('Desejo para 2027'), { target: { value: 'Paz' } });
    fireEvent.click(screen.getByText('À Carla.'));
    fireEvent.click(screen.getByLabelText('Mostrar o cartão Entregamos'));
    fireEvent.click(screen.getByText('Compartilhar com as squads'));
    await waitFor(() => expect(api.compartilhar).toHaveBeenCalledWith(2026, 'ALFA', true));
    expect(api.montar).toHaveBeenCalledTimes(1);
    expect(api.montar).toHaveBeenCalledWith(2026, 'ALFA', { ocultos: ['entregamos'], destaques: '', desejo: 'Paz', escolhidas: ['f1'] });
    expect(api.montar.mock.invocationCallOrder[0]).toBeLessThan(api.compartilhar.mock.invocationCallOrder[0]);
    expect(await screen.findByText('Levar para um grupo')).toBeTruthy();
  });
  it('se não salvou, não compartilha', async () => {
    api.montar.mockRejectedValue(new Error('caiu'));
    render(<MontagemDaHistoria />);
    fireEvent.change(await screen.findByLabelText('Desejo para 2027'), { target: { value: 'Paz' } });
    await act(async () => { fireEvent.click(screen.getByText('Compartilhar com as squads')); });
    await screen.findByText('Tentar de novo');
    expect(api.compartilhar).not.toHaveBeenCalled();
  });
  it('cartão sem dado fica desligado e o desejo do ano passado aparece', async () => {
    render(<MontagemDaHistoria />);
    expect((await screen.findByLabelText('Mostrar o cartão Decidimos')).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Menos fila')).toBeTruthy();
  });
  it('só com a capa não dá para compartilhar; escrever o desejo libera', async () => {
    api.historia.mockResolvedValue({ ...H, numeros: { ...H.numeros, entregues: 0, retros: 0 } });
    render(<MontagemDaHistoria />);
    const botao = await screen.findByText('Compartilhar com as squads');
    expect(botao.hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Desejo para 2027'), { target: { value: 'Paz' } });
    expect(botao.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText(/falta mais um cartão/)).toBeNull();
  });
  it('sem gestão, só o convite para escrever a frase', async () => {
    api.historia.mockResolvedValue({ ...H, podeMontar: false });
    render(<MontagemDaHistoria />);
    expect(await screen.findByText('Quem monta é a liderança da squad')).toBeTruthy();
  });
});

describe('frase', () => {
  it('traz a já enviada e envia a nova no tipo escolhido', async () => {
    api.minhaFrase.mockResolvedValue(H);
    render(<MinhaFrase />);
    fireEvent.click(await screen.findByText('O momento do ano'));
    const campo = screen.getByLabelText('Qual foi o momento?') as HTMLTextAreaElement;
    expect(campo.value).toBe('A virada.');
    fireEvent.change(campo, { target: { value: 'O dia 20' } });
    fireEvent.click(screen.getByText('Enviar para a squad'));
    await waitFor(() => expect(api.minhaFrase).toHaveBeenCalledWith(2026, 'ALFA', 'MOMENTO', 'O dia 20'));
  });
});

it('a imagem só oferece número que existe e que a história mostra', () => {
  expect(numerosDaImagem({ ...H, ocultos: ['entregamos'] }).map((n) => `${n.valor} ${n.rotulo}`)).toEqual(['1 retro do time', '4 ideias lançadas', '9 pessoas no time']);
});
