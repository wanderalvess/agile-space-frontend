import { describe, expect, it } from 'vitest';
import { anoDaTela, anoDoNosso, cartoesDaHistoria, ceu, cidade, lugaresNoCeu, resumoDoCartao, type HistoriaDaSquad } from '../nosso-ano';
import { AJUSTE_INICIAL, areaDaFoto, arrastar, cena, encaixarTitulo, FUNDOS, lerEscolhas, PALETAS, recorte, type EscolhasDaImagem } from '../nosso-ano-imagem';

export const HISTORIA: HistoriaDaSquad = {
  squadId: 'ALFA', nome: 'Squad Alfa', ano: 2026, compartilhada: true, daSquad: true, podeMontar: true, aberto: true, ocultos: [], destaques: null,
  desejo: 'Publicar toda semana.', desejoAnterior: null, recados: [], minhasReacoes: [],
  numeros: { pessoas: 9, siglas: ['AF'], entregues: 214, entreguesDesde: '2026-03-02', estimadas: 96, consensos: 61, retros: 18, cartaoMaisVotado: { texto: 'Avisar cedo', votos: 7, mes: 3 }, ideias: 0 },
  frases: [{ id: 'f1', tipo: 'OBRIGADO', texto: 'À Carla.', autor: 'Bruno', escolhida: true, minha: false }],
};
const conta = (d: string) => (d.match(/M/g) ?? []).length;

describe('período e ano', () => {
  it.each([
    ['2026-12-14T23:59:00-03:00', null], ['2026-12-15T00:00:00-03:00', 2026], ['2027-01-15T23:59:00-03:00', 2026], ['2027-01-16T00:00:00-03:00', null],
  ])('Home em %s: %s', (d, ano) => expect(anoDoNosso(new Date(d))).toBe(ano));
  it('o endereço manda; ano inválido cai no da vez', () => {
    const dez = new Date(2026, 11, 25), jan = new Date(2027, 0, 10);
    expect([anoDaTela('2025', dez), anoDaTela('9999', dez), anoDaTela(null, dez), anoDaTela('x', jan)]).toEqual([2025, 2026, 2026, 2026]);
  });
});

describe('cartões', () => {
  it('sem dado não aparece; escondido também não', () => {
    expect(cartoesDaHistoria(HISTORIA)).toHaveLength(6);
    const vazia = { ...HISTORIA, desejo: null, frases: [{ ...HISTORIA.frases[0], escolhida: false }], numeros: { ...HISTORIA.numeros, entregues: 0, estimadas: 0, retros: 0 } };
    expect(cartoesDaHistoria(vazia)).toEqual(['abertura']);
    expect(cartoesDaHistoria({ ...HISTORIA, ocultos: ['decidimos', 'abertura'] })).toEqual(['entregamos', 'aprendemos', 'obrigado', 'desejo']);
  });
  it('diz desde quando conta', () => expect(resumoDoCartao(HISTORIA, 'entregamos')).toBe('214 tarefas concluídas, contadas desde março'));
});

describe('desenhos', () => {
  const area = { x: 2, largura: 386, chao: 844, altura: 500, base: 104 };
  it.each([1, 7, 214, 600])('%i entregas = o mesmo número de janelas acesas', (n) => {
    const c = cidade(n, area);
    expect([conta(c.acesas), c.nAcesas, c.porJanela]).toEqual([n, n, 1]);
  });
  it('acima de 600, a janela vale mais de uma', () => {
    const c = cidade(1500, area);
    expect(c.porJanela).toBe(3);
    expect(conta(c.acesas)).toBe(500);
  });
  it('estrela nova não mexe nas anteriores', () => expect(ceu(11, 100, 100).startsWith(ceu(10, 100, 100))).toBe(true));
  it('todas as squads com fogo do mesmo tamanho e dentro do céu', () => {
    for (const n of [1, 2, 6, 13, 40]) {
      const l = lugaresNoCeu(n, 1080, 300);
      expect(l).toHaveLength(n);
      expect(new Set(l.map((p) => p.r)).size).toBe(1);
      for (const p of l) expect(p.x - p.r >= 0 && p.x + p.r <= 1080 && p.y - p.r >= 0 && p.y + p.r <= 300).toBe(true);
    }
  });
});

describe('foto', () => {
  const foto = { url: '', largura: 2000, altura: 1000 };
  it.each([[true, true], [true, false], [false, true], [false, false]])('em pé %s, inteira %s: cobre a área em qualquer ajuste', (v, cheia) => {
    const area = areaDaFoto(v, cheia);
    for (const x of [0, 0.5, 1]) for (const y of [0, 1]) for (const zoom of [1, 3]) {
      const r = recorte(foto, area, { x, y, zoom });
      expect(r.esquerda <= 0.01 && r.topo <= 0.01 && r.esquerda + r.largura >= area.largura - 0.01 && r.topo + r.altura >= area.altura - 0.01).toBe(true);
    }
  });
  it('arrastar acompanha o dedo e para na borda', () => {
    const area = areaDaFoto(false, true);
    const antes = recorte(foto, area, AJUSTE_INICIAL);
    const a = arrastar(foto, area, AJUSTE_INICIAL, 100, 50);
    expect(recorte(foto, area, a).esquerda - antes.esquerda).toBeCloseTo(100);
    expect(a.y).toBe(0.5);
    expect(arrastar(foto, area, a, 9999, 0).x).toBe(0);
  });
});

describe('imagem', () => {
  it('título em duas linhas, sem passar da área', () => {
    expect(encaixarTitulo('Nosso 2026', false).linhas).toEqual(['Nosso', '2026']);
    const { linhas, tamanho } = encaixarTitulo('Um ano para nao esquecer', false);
    expect(Math.max(...linhas.map((x) => x.length)) * tamanho * 0.57).toBeLessThanOrEqual(541);
  });
  it('todo fundo desenha nos dois formatos, sem número quebrado', () => {
    for (const [f] of FUNDOS) for (const v of [true, false]) expect(JSON.stringify(cena(f, PALETAS.noite, v))).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('escolha guardada estragada volta ao padrão', () => {
    const padrao: EscolhasDaImagem = { fundo: 'cidade', paleta: 'noite', emPe: false, fotoCheia: false, titulo: 'T', modo: 'nada', numeros: [], frase: '' };
    expect(lerEscolhas({ fundo: 'x', paleta: 'toString', titulo: 5, modo: 'z', numeros: 'a' }, padrao)).toEqual(padrao);
    expect(lerEscolhas(null, padrao)).toEqual(padrao);
    expect(lerEscolhas({ fundo: 'praia', emPe: true }, padrao)).toMatchObject({ fundo: 'praia', emPe: true });
  });
});
