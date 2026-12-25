/** "Nosso 2026": regras de tela e desenhos da história da squad. Funções puras, sem React. */

export const TIPOS_FRASE = [
  { id: 'MOMENTO', nome: 'O momento do ano', pergunta: 'Qual foi o momento?', exemplo: 'O dia em que…' },
  { id: 'OBRIGADO', nome: 'Obrigado a…', pergunta: 'A quem você agradece, e por quê?', exemplo: 'À Carla, por…' },
  { id: 'DESEJO', nome: 'No ano que vem eu quero…', pergunta: 'O que você quer para o time?', exemplo: 'Queremos…' },
] as const;
export type TipoFrase = (typeof TIPOS_FRASE)[number]['id'];

export interface NumerosDaSquad {
  pessoas: number;
  siglas: string[];
  entregues: number;
  /** AAAA-MM-DD, só quando o dado do Jira não cobre o ano inteiro. */
  entreguesDesde: string | null;
  estimadas: number;
  consensos: number;
  retros: number;
  cartaoMaisVotado: { texto: string; votos: number; mes: number } | null;
  ideias: number;
}
export interface Frase { id: string; tipo: TipoFrase; texto: string; autor: string; escolhida: boolean; minha: boolean }
export interface Recado { id: string; texto: string; autor: string; squad: string | null; podeApagar: boolean }
export type Reacao = 'COMEMORAR' | 'AMEI';
export type CartaoId = 'abertura' | 'entregamos' | 'decidimos' | 'aprendemos' | 'obrigado' | 'desejo';

export interface HistoriaDaSquad {
  squadId: string;
  nome: string;
  ano: number;
  compartilhada: boolean;
  daSquad: boolean;
  podeMontar: boolean;
  aberto: boolean;
  ocultos: CartaoId[];
  destaques: string | null;
  desejo: string | null;
  desejoAnterior: string | null;
  numeros: NumerosDaSquad;
  frases: Frase[];
  recados: Recado[];
  minhasReacoes: Reacao[];
}
export interface NoMural { squadId: string; nome: string; desejo: string | null; minhasReacoes: Reacao[]; recados: Recado[] }
export interface MuralDaVirada { ano: number; aberto: boolean; ate: string; estrelas: number; historias: NoMural[] }

/** Do mais escuro da noite ao amanhecer. */
export const CARTOES: readonly { id: CartaoId; nome: string; fundo: string }[] = [
  { id: 'abertura', nome: 'Abertura', fundo: '#0b1530' },
  { id: 'entregamos', nome: 'Entregamos', fundo: '#0b1530' },
  { id: 'decidimos', nome: 'Decidimos', fundo: '#1d2660' },
  { id: 'aprendemos', nome: 'Aprendemos', fundo: '#3a2263' },
  { id: 'obrigado', nome: 'Obrigado', fundo: '#7a2350' },
  { id: 'desejo', nome: 'Que venha o próximo', fundo: '#bc3f0c' },
];

export const CORES_DOS_FOGOS = ['#fbbf24', '#38bdf8', '#f97316', '#f9a8d4', '#6ee7b7', '#c4b5fd'] as const;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (mes: number) => MESES[mes - 1] ?? '';
export const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/** Ano do "Nosso (ano)" na Home: de 15/12 a 15/1, em Brasília. Em janeiro ainda é o que acabou. */
export function anoDoNosso(agora: Date): number | null {
  const [ano, mes, dia] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora).split('-').map(Number);
  if (mes === 12 && dia >= 15) return ano;
  return mes === 1 && dia <= 15 ? ano - 1 : null;
}

/** Ano pedido no endereço; sem ele (ou inválido), o da vez: até novembro, o ano passado. */
export function anoDaTela(pedido: string | null | undefined, agora: Date): number {
  const n = Number(pedido);
  if (Number.isInteger(n) && n >= 2025 && n <= agora.getFullYear()) return n;
  return agora.getMonth() === 11 ? agora.getFullYear() : agora.getFullYear() - 1;
}

/** Há o que mostrar neste cartão? Sem dado ele não aparece, em vez de aparecer com zero. */
export function temDado(h: HistoriaDaSquad, id: CartaoId): boolean {
  const n = h.numeros;
  const escolhidas = h.frases.filter((f) => f.escolhida);
  switch (id) {
    case 'abertura': return true;
    case 'entregamos': return n.entregues > 0;
    case 'decidimos': return n.estimadas > 0;
    case 'aprendemos': return n.retros > 0;
    case 'obrigado': return escolhidas.some((f) => f.tipo !== 'DESEJO');
    case 'desejo': return !!h.desejo || escolhidas.some((f) => f.tipo === 'DESEJO');
  }
}

export function cartoesDaHistoria(h: HistoriaDaSquad): CartaoId[] {
  return CARTOES.map((c) => c.id).filter((id) => !h.ocultos.includes(id) && temDado(h, id));
}

/** Uma linha sobre o que cada cartão vai dizer, para quem monta. */
export function resumoDoCartao(h: HistoriaDaSquad, id: CartaoId): string {
  const n = h.numeros;
  const escolhidas = h.frases.filter((f) => f.escolhida);
  if (!temDado(h, id)) {
    return { abertura: '', entregamos: 'Sem entregas do Jira neste ano', decidimos: 'Sem votações no Poker neste ano', aprendemos: 'Sem retros neste ano',
      obrigado: 'Escolha ao menos uma frase do time', desejo: 'Escreva o desejo da squad' }[id];
  }
  switch (id) {
    case 'abertura': return n.pessoas > 0 ? `Nome da squad e ${n.pessoas === 1 ? 'a pessoa' : `as ${n.pessoas} pessoas`} do time` : 'Nome da squad';
    case 'entregamos': return plural(n.entregues, 'tarefa concluída', 'tarefas concluídas') + (n.entreguesDesde ? `, contadas desde ${desde(n.entreguesDesde)}` : '');
    case 'decidimos': return plural(n.estimadas, 'tarefa', 'tarefas') + ` no Poker, ${n.consensos} com consenso`;
    case 'aprendemos': return plural(n.retros, 'retro', 'retros') + (n.cartaoMaisVotado ? ' e o cartão mais votado' : '');
    case 'obrigado': return plural(escolhidas.filter((f) => f.tipo !== 'DESEJO').length, 'frase do time', 'frases do time');
    case 'desejo': return 'O desejo da squad';
  }
}

export const desde = (iso: string) => nomeDoMes(Number(iso.slice(5, 7)));

// ---------------------------------------------------------------- desenhos

const f1 = (v: number) => v.toFixed(1);

/** Explosão de fogo de artifício: riscos do meio para fora, um longo e um curto. */
export function fogo(x: number, y: number, r: number, riscos: number): string {
  let d = '';
  for (let k = 0; k < riscos; k++) {
    const a = (k * 2 * Math.PI) / riscos;
    const fora = k % 2 ? r * 0.7 : r;
    d += `M${f1(x + Math.cos(a) * r * 0.32)} ${f1(y + Math.sin(a) * r * 0.32)}L${f1(x + Math.cos(a) * fora)} ${f1(y + Math.sin(a) * fora)}`;
  }
  return d;
}

/** Pontos espalhados sem repetir padrão (sequência áurea). Cada estrela nova não mexe nas anteriores. */
export function ceu(n: number, largura: number, altura: number): string {
  let d = '';
  for (let k = 1; k <= n; k++) d += `M${f1(((k * 0.6180339) % 1) * largura)} ${f1(((k * 0.7548777) % 1) * altura)}h0.1`;
  return d;
}

export const MAX_JANELAS = 600;

export interface Cidade { predios: string; acesas: string; apagadas: string; nAcesas: number; porJanela: number }

/**
 * Cidade com exatamente uma janela acesa por tarefa entregue. A janela encolhe até caberem todas; passando de
 * {@link MAX_JANELAS}, cada uma passa a valer mais de uma tarefa (`porJanela`), e a tela diz isso.
 */
export function cidade(entregues: number, area: { x: number; largura: number; chao: number; altura: number; base: number }): Cidade {
  const porJanela = Math.max(1, Math.ceil(entregues / MAX_JANELAS));
  const nAcesas = Math.ceil(entregues / porJanela);
  const alturas = [0.62, 0.92, 0.54, 1, 0.7, 0.85];
  const larguras = [4, 5, 3, 6, 4, 4];
  const monta = (cw: number) => {
    const ch = cw * 1.22;
    const linhas = Math.max(1, Math.floor((area.altura - area.base) / ch));
    const predios: { x: number; colunas: number; linhas: number }[] = [];
    const fim = area.x + area.largura;
    let x = area.x;
    // Prédio que não cabe inteiro não entra: janela cortada na borda faria a conta não fechar.
    for (let i = 0; fim - x >= cw * 2 + 3; i++) {
      const colunas = Math.min(larguras[i % 6], Math.floor((fim - x - 3) / cw));
      predios.push({ x, colunas, linhas: Math.max(1, Math.round(linhas * alturas[i % 6])) });
      x += colunas * cw + 4;
    }
    const sobra = (fim - x) / 2;
    predios.forEach((p) => { p.x += sobra; });
    return { cw, ch, predios, total: predios.reduce((s, p) => s + p.colunas * p.linhas, 0) };
  };
  let m = monta(30);
  while (m.total < nAcesas * 1.15 && m.cw > 4) m = monta(m.cw - 0.5);

  const janelas: string[] = [];
  let predios = '';
  for (const p of m.predios) {
    const w = p.colunas * m.cw + 3;
    const h = p.linhas * m.ch + area.base + m.ch * 0.4;
    predios += `M${f1(p.x)} ${f1(area.chao - h)}h${f1(w)}v${f1(h)}h-${f1(w)}z`;
    for (let l = 0; l < p.linhas; l++) for (let c = 0; c < p.colunas; c++) {
      const jw = m.cw * 0.57, jh = m.ch * 0.6;
      janelas.push(`M${f1(p.x + 1.5 + c * m.cw + (m.cw - jw) / 2)} ${f1(area.chao - h + m.ch * 0.4 + l * m.ch)}h${f1(jw)}v${f1(jh)}h-${f1(jw)}z`);
    }
  }
  // Sorteio fixo: quais ficam acesas não muda a cada desenho, e a conta fecha exata.
  const ordem = janelas.map((_, i) => i).sort((a, b) => ((a * 0.6180339) % 1) - ((b * 0.6180339) % 1));
  const on = new Set(ordem.slice(0, nAcesas));
  return {
    predios, nAcesas: on.size, porJanela,
    acesas: janelas.filter((_, i) => on.has(i)).join(''),
    apagadas: janelas.filter((_, i) => !on.has(i)).join(''),
  };
}

/** Lugar de cada squad no céu: mesmo tamanho para todas, sem depender de reação nenhuma. */
export function lugaresNoCeu(n: number, largura: number, altura: number): { x: number; y: number; r: number }[] {
  if (n <= 0) return [];
  const colunas = Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * largura) / altura))));
  const linhas = Math.ceil(n / colunas);
  // Fileiras equilibradas (3 e 3, nunca 5 e 1), as primeiras com uma a mais quando a conta não fecha.
  const base = Math.floor(n / linhas), extra = n % linhas;
  const cw = largura / Math.ceil(n / linhas), ch = altura / linhas;
  const r = Math.min(cw, ch) * 0.42;
  return Array.from({ length: n }, (_, i) => {
    const nasCheias = extra * (base + 1);
    const l = i < nasCheias ? Math.floor(i / (base + 1)) : extra + Math.floor((i - nasCheias) / base);
    const nesta = l < extra ? base + 1 : base;
    const c = i < nasCheias ? i % (base + 1) : (i - nasCheias) % base;
    return { x: (largura - nesta * cw) / 2 + (c + 0.5) * cw, y: (l + 0.5) * ch + (c % 2 ? 1 : -1) * Math.max(0, ch / 2 - r) * 0.7, r };
  });
}
