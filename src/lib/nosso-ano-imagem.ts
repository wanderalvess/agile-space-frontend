/** Desenhos da imagem "Nosso (ano)" para levar a um grupo: fundo, cores e título. Tudo em 1080 px de largura. */
import { ceu, fogo } from './nosso-ano';

export const FUNDOS = [
  ['cidade', 'Cidade'], ['fogos', 'Fogos'], ['amanhecer', 'Amanhecer'], ['praia', 'Praia'],
  ['confete', 'Confete'], ['brinde', 'Brinde'], ['gigante', 'Ano gigante'], ['foto', 'Sua foto'],
] as const;
export type FundoId = (typeof FUNDOS)[number][0];

/** bg fundo, f1/f2 planos do desenho, a/b/c destaques, t texto. */
export const PALETAS = {
  noite: { nome: 'Noite', bg: '#0b1530', f1: '#1b2c5c', f2: '#2a3d73', a: '#fbbf24', b: '#f97316', c: '#38bdf8', t: '#ffffff' },
  amanhecer: { nome: 'Amanhecer', bg: '#b43a0a', f1: '#962f07', f2: '#7c2604', a: '#fcd34d', b: '#ffedd5', c: '#fdba74', t: '#ffffff' },
  mar: { nome: 'Mar', bg: '#064e4a', f1: '#0a625c', f2: '#0e7a72', a: '#fde68a', b: '#5eead4', c: '#fb923c', t: '#ffffff' },
  vinho: { nome: 'Vinho', bg: '#5b1a40', f1: '#772553', f2: '#93346a', a: '#fcd34d', b: '#f9a8d4', c: '#fb923c', t: '#ffffff' },
  clara: { nome: 'Clara', bg: '#e8f0ff', f1: '#c3d4f7', f2: '#a3bbee', a: '#b83a0a', b: '#1d4ed8', c: '#f59e0b', t: '#0b1530' },
} as const;
export type PaletaId = keyof typeof PALETAS;
export type Paleta = (typeof PALETAS)[PaletaId];

export const MAX_TITULO = 24;
export const MAX_FRASE_DA_IMAGEM = 90;

export interface EscolhasDaImagem {
  fundo: FundoId;
  paleta: PaletaId;
  emPe: boolean;
  /** Só para o fundo "Sua foto": ela ocupa a imagem inteira, com o texto por cima. */
  fotoCheia: boolean;
  titulo: string;
  modo: 'numeros' | 'frase' | 'nada';
  numeros: string[];
  frase: string;
}

/** O que ficou guardado no navegador pode ser velho ou mexido: só entra o que ainda existe. */
export function lerEscolhas(cru: unknown, padrao: EscolhasDaImagem): EscolhasDaImagem {
  const o = (cru && typeof cru === 'object' ? cru : {}) as Partial<EscolhasDaImagem>;
  return {
    fundo: FUNDOS.some(([id]) => id === o.fundo) ? o.fundo! : padrao.fundo,
    paleta: typeof o.paleta === 'string' && Object.hasOwn(PALETAS, o.paleta) ? o.paleta : padrao.paleta,
    emPe: typeof o.emPe === 'boolean' ? o.emPe : padrao.emPe,
    fotoCheia: typeof o.fotoCheia === 'boolean' ? o.fotoCheia : padrao.fotoCheia,
    titulo: typeof o.titulo === 'string' ? o.titulo.slice(0, MAX_TITULO) : padrao.titulo,
    modo: o.modo === 'numeros' || o.modo === 'frase' || o.modo === 'nada' ? o.modo : padrao.modo,
    numeros: Array.isArray(o.numeros) ? o.numeros.filter((x) => typeof x === 'string').slice(0, 3) : padrao.numeros,
    frase: typeof o.frase === 'string' ? o.frase.slice(0, MAX_FRASE_DA_IMAGEM) : padrao.frase,
  };
}

/** A foto já reduzida, só na memória do navegador. */
export interface Foto { url: string; largura: number; altura: number }
/** x e y vão de 0 a 1: qual ponta da sobra aparece. zoom vai de 1 (a foto só cobre a área) a 3. */
export interface Ajuste { x: number; y: number; zoom: number }
export const AJUSTE_INICIAL: Ajuste = { x: 0.5, y: 0.5, zoom: 1 };
export const ZOOM_MAX = 3;

/** Faixa de baixo, em cor sólida, quando a foto ocupa a imagem inteira: assim o texto não cai sobre os rostos. */
export const RODAPE_DA_FOTO = 260;

export function areaDaFoto(emPe: boolean, cheia: boolean) {
  return { largura: 1080, altura: cheia ? (emPe ? 1920 : 1080) - RODAPE_DA_FOTO : emPe ? 940 : 380 };
}

/** Onde a foto fica dentro da área: sempre cobre tudo, sem faixa vazia. */
export function recorte(foto: Foto, area: { largura: number; altura: number }, a: Ajuste) {
  const k = Math.max(area.largura / foto.largura, area.altura / foto.altura) * a.zoom;
  const largura = foto.largura * k, altura = foto.altura * k;
  return { largura, altura, esquerda: -(largura - area.largura) * a.x, topo: -(altura - area.altura) * a.y };
}

/** Arrastar (px da imagem real) leva a foto junto, até a borda dela. */
export function arrastar(foto: Foto, area: { largura: number; altura: number }, a: Ajuste, dx: number, dy: number): Ajuste {
  const r = recorte(foto, area, a);
  const eixo = (v: number, d: number, sobra: number) => (sobra < 1 ? v : Math.min(1, Math.max(0, v - d / sobra)));
  return { ...a, x: eixo(a.x, dx, r.largura - area.largura), y: eixo(a.y, dy, r.altura - area.altura) };
}

/** Título em até duas linhas equilibradas, no maior tamanho que cabe na área livre do fundo. */
export function encaixarTitulo(titulo: string, emPe: boolean): { linhas: string[]; tamanho: number } {
  const palavras = titulo.trim().split(/\s+/);
  let linhas = [palavras.join(' ')];
  let melhor = Infinity;
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i).join(' '), b = palavras.slice(i).join(' ');
    const m = Math.max(a.length, b.length);
    if (m < melhor) { melhor = m; linhas = [a, b]; }
  }
  const maior = Math.max(1, ...linhas.map((l) => l.length));
  return { linhas, tamanho: Math.round(Math.min(emPe ? 200 : 164, (emPe ? 900 : 540) / (0.57 * maior))) };
}

export interface Camada { d: string; f: string; s: string; w: number }

const f1 = (v: number) => v.toFixed(1);
const bola = (x: number, y: number, r: number) => `M${f1(x - r)} ${f1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const sorte = (k: number) => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s) - 0.5; };
const espalha = (k: number, passo: number, total: number) => ((k * passo) % 1) * total;

export function cena(fundo: FundoId, p: Paleta, v: boolean): Camada[] {
  const H = v ? 1920 : 1080;
  const out: Camada[] = [];
  const cheio = (d: string, f: string) => out.push({ d, f, s: 'none', w: 0 });
  const risco = (d: string, s: string, w: number) => out.push({ d, f: 'none', s, w });
  const solta = (x: number, y: number, r: number, n: number, cor: string) => risco(fogo(x, y, r, n), cor, Math.max(5, r / 22));
  const estrelas = (n: number) => risco(ceu(n, 1080, H * 0.68), p.f2, 6);
  const par = () => {
    if (v) { solta(600, 340, 290, 30, p.a); solta(600, 340, 160, 18, p.b); solta(230, 575, 92, 16, p.c); }
    else { solta(800, 235, 200, 28, p.a); solta(800, 235, 110, 16, p.b); solta(985, 455, 62, 14, p.c); }
  };

  if (fundo === 'cidade') {
    estrelas(34); par();
    const cols = v ? [4, 6, 4, 6, 5, 4] : [7, 9, 6, 10, 8, 7], lin = v ? [8, 12, 7, 13, 9, 10] : [5, 7, 4, 8, 6, 6];
    const cw = v ? 36 : 22, ch = v ? 38 : 26, jw = v ? 20 : 12, jh = v ? 24 : 16;
    let x = -4, n = 0, predios = '', on = '', off = '';
    cols.forEach((c, i) => {
      const l = c * cw + 8, h = lin[i] * ch + 28, t = H - h;
      predios += `M${x} ${t}h${l}v${h}h-${l}z`;
      for (let a = 0; a < lin[i]; a++) for (let k = 0; k < c; k++) {
        const j = `M${x + 4 + (cw - jw) / 2 + k * cw} ${t + 12 + a * ch}h${jw}v${jh}h-${jw}z`;
        if ((n++ * 57) % 295 < 80) off += j; else on += j;
      }
      x += l;
    });
    cheio(predios, p.f1); cheio(off, p.f2); cheio(on, p.a);
  }
  if (fundo === 'fogos') {
    estrelas(50);
    const q: [number, number, number, number, 'a' | 'b' | 'c'][] = v
      ? [[560, 300, 250, 28, 'a'], [200, 170, 110, 18, 'c'], [920, 520, 120, 18, 'b'], [170, 520, 95, 16, 'b'], [300, 1600, 220, 26, 'b'], [780, 1500, 170, 22, 'c'], [840, 1770, 130, 20, 'a'], [90, 1840, 70, 14, 'c'], [560, 1840, 80, 14, 'a']]
      : [[810, 230, 190, 26, 'a'], [985, 455, 66, 14, 'c'], [180, 880, 135, 20, 'c'], [445, 960, 95, 16, 'b'], [710, 865, 150, 22, 'a'], [960, 930, 105, 18, 'b'], [330, 765, 48, 12, 'a']];
    q.forEach(([x, y, r, n, c]) => solta(x, y, r, n, p[c]));
  }
  if (fundo === 'amanhecer') {
    const r = v ? 400 : 250;
    let d = '';
    for (let k = 0; k <= 16; k++) {
      const a = Math.PI * (1 + k / 16), fora = r + (k % 2 ? 80 : 125);
      d += `M${f1(540 + Math.cos(a) * (r + 34))} ${f1(H + Math.sin(a) * (r + 34))}L${f1(540 + Math.cos(a) * fora)} ${f1(H + Math.sin(a) * fora)}`;
    }
    risco(d, p.a, 13); cheio(bola(540, H, r), p.a);
    const ave = ([x, y, t]: number[]) => `M${x - t} ${y - t * 0.35}q${t * 0.6} ${-t * 0.3} ${t} ${t * 0.35}q${t * 0.4} ${-t * 0.65} ${t} ${-t * 0.35}`;
    risco((v ? [[640, 300, 90], [820, 420, 60], [380, 460, 50]] : [[800, 190, 80], [930, 300, 52], [700, 330, 42]]).map(ave).join(''), p.b, 11);
  }
  if (fundo === 'praia') {
    estrelas(30); par();
    const mar = H - (v ? 500 : 330);
    const onda = (y: number, amp: number, inverte: boolean) => {
      let d = `M-60 ${H}V${y}`;
      for (let x = -60; x < 1140; x += 120) d += `q30 ${inverte ? amp : -amp} 60 0q30 ${inverte ? -amp : amp} 60 0`;
      return `${d}V${H}z`;
    };
    cheio(onda(mar, 0, false), p.f1);
    let luz = '';
    for (let k = 0; k < (v ? 9 : 6); k++) { const l = 190 - k * 14, x = (v ? 600 : 800) + (k % 2 ? 26 : -20); luz += `M${x - l / 2} ${mar + 34 + k * 26}h${l}`; }
    risco(luz, p.a, 9);
    cheio(onda(H - (v ? 230 : 130), 26, false), p.f2); cheio(onda(H - (v ? 110 : 55), 26, true), p.b);
    const bx = v ? 250 : 300, by = mar + (v ? 150 : 128);
    cheio(`M${bx - 92} ${by}h184l-34 44h-116z`, p.c); cheio(`M${bx - 6} ${by - 14}v-150l-78 150zM${bx + 8} ${by - 14}v-118l62 118z`, p.t);
  }
  if (fundo === 'confete') {
    const l = ['', '', '', ''];
    for (let k = 1; k < (v ? 330 : 210); k++) {
      const x = espalha(k, 0.6180339, 1080) + sorte(k) * 90, y = espalha(k, 0.7548777, H) + sorte(k + 500) * 90;
      // O papel não cai em cima do título nem dos números.
      if (!(v ? y < 640 || y > 1410 : y > 735 || (x > 640 && y < 420) || y < 46)) continue;
      const a = sorte(k + 900) * 6.3, s = 13 + (k % 4) * 4, c = Math.cos(a), z = Math.sin(a);
      const q = (u: number, m: number) => `${f1(x + u * c - m * z)} ${f1(y + u * z + m * c)}`;
      l[Math.floor((sorte(k + 1300) + 0.5) * 3.99)] += k % 3 ? `M${q(-s, -s * 0.45)}L${q(s, -s * 0.45)}L${q(s, s * 0.45)}L${q(-s, s * 0.45)}z` : bola(x, y, s * 0.55);
    }
    [p.a, p.b, p.c, p.f2].forEach((cor, i) => cheio(l[i], cor));
  }
  if (fundo === 'brinde') {
    const taca = (cx: number, cy: number, ang: number, e: number, bebida: string) => {
      const c = Math.cos(ang), z = Math.sin(ang), q = (u: number, m: number) => `${f1(cx + (u * c - m * z) * e)} ${f1(cy + (u * z + m * c) * e)}`;
      cheio(`M${q(-34, -70)}L${q(34, -70)}C${q(34, 10)} ${q(18, 46)} ${q(0, 50)}C${q(-18, 46)} ${q(-34, 10)} ${q(-34, -70)}z`, bebida);
      risco(`M${q(-38, -130)}C${q(-46, 0)} ${q(-24, 52)} ${q(0, 56)}C${q(24, 52)} ${q(46, 0)} ${q(38, -130)}zM${q(0, 56)}L${q(0, 150)}M${q(-36, 152)}L${q(36, 152)}`, p.t, 7 * e);
    };
    const [x, y, e] = v ? [560, 390, 1.75] : [815, 275, 1.12];
    taca(x - 82 * e, y, 0.26, e, p.a); taca(x + 82 * e, y, -0.26, e, p.b);
    risco([[-40, -150, -66, -186], [0, -160, 0, -206], [40, -150, 66, -186]].map(([a, b, c, d]) => `M${x + a * e} ${y + b * e}L${x + c * e} ${y + d * e}`).join(''), p.c, 7 * e);
    let b1 = '', b2 = '';
    const base = v ? 1370 : 740;
    for (let k = 1; k < 64; k++) {
      const t = Math.max(0, Math.min(1, espalha(k, 0.7548777, 1) + sorte(k + 500) * 0.2));
      const d = bola(espalha(k, 0.6180339, 1080) + sorte(k) * 110, base + t * (H - base), Math.round(7 + t * t * (v ? 46 : 34)));
      if (k % 3) b1 += d; else b2 += d;
    }
    cheio(b1, p.f1); cheio(b2, p.a);
  }
  if ((fundo === 'gigante' || fundo === 'foto') && !v) par();
  return out;
}
