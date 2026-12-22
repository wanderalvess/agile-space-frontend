/**
 * Temas de época (Natal, Ano Novo, Carnaval…): qual está valendo num dia. Função pura, sem tela.
 * A virada de um para o outro acontece sozinha, pela data de Brasília; fora das janelas não há tema.
 */
export type Epoca = 'ano-novo' | 'carnaval' | 'pascoa' | 'junina' | 'criancas' | 'black-friday' | 'natal';

export interface EpocaAtiva {
  id: Epoca;
  frase: string;
}

const DIA_MS = 86_400_000;
const dia = (ano: number, mes: number, d: number) => Date.UTC(ano, mes - 1, d);

/** Domingo de Páscoa (Meeus/Jones/Butcher), em ms UTC. Dele saem as datas do Carnaval. */
export function pascoa(ano: number): number {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return dia(ano, Math.floor(n / 31), (n % 31) + 1);
}

/** Black Friday: a sexta depois da quarta quinta-feira de novembro. */
export function blackFriday(ano: number): number {
  const primeiro = dia(ano, 11, 1);
  const ateQuinta = (4 - new Date(primeiro).getUTCDay() + 7) % 7;
  return primeiro + (ateQuinta + 22) * DIA_MS;
}

interface Janela {
  id: Epoca;
  /** Primeiro e último dia, os dois inclusive. `ano` é o do primeiro dia. */
  de: (ano: number) => number;
  ate: (ano: number) => number;
  frase: (anoDeHoje: number, mesDeHoje: number) => string;
}

/** As janelas não se sobrepõem (há teste para isso). Tema novo: uma linha aqui e um enfeite em `Enfeite.tsx`. */
export const JANELAS: readonly Janela[] = [
  { id: 'carnaval', de: (a) => pascoa(a) - 51 * DIA_MS, ate: (a) => pascoa(a) - 46 * DIA_MS, frase: () => 'Bom Carnaval' },
  { id: 'pascoa', de: (a) => pascoa(a) - 7 * DIA_MS, ate: pascoa, frase: () => 'Feliz Páscoa' },
  { id: 'junina', de: (a) => dia(a, 6, 10), ate: (a) => dia(a, 6, 30), frase: () => 'Boas festas juninas' },
  { id: 'criancas', de: (a) => dia(a, 10, 5), ate: (a) => dia(a, 10, 12), frase: () => 'Feliz Dia das Crianças' },
  { id: 'black-friday', de: (a) => blackFriday(a) - 4 * DIA_MS, ate: blackFriday, frase: () => 'Semana da Black Friday' },
  { id: 'natal', de: (a) => dia(a, 12, 1), ate: (a) => dia(a, 12, 25), frase: () => 'Boas festas' },
  { id: 'ano-novo', de: (a) => dia(a, 12, 26), ate: (a) => dia(a + 1, 1, 5), frase: (ano, mes) => (mes === 12 ? `Vem aí ${ano + 1}` : `Feliz ${ano}`) },
];

/** Dia civil em Brasília, qualquer que seja o fuso do computador. */
function hojeEmBrasilia(agora: Date) {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(agora);
  const v = (tipo: string) => Number(partes.find((p) => p.type === tipo)!.value);
  return { ano: v('year'), mes: v('month'), ms: dia(v('year'), v('month'), v('day')) };
}

export function epocaDaData(agora: Date): EpocaAtiva | null {
  const { ano, mes, ms } = hojeEmBrasilia(agora);
  // O ano anterior cobre a janela que atravessa a virada (Ano Novo).
  const j = JANELAS.find((x) => [ano - 1, ano].some((a) => ms >= x.de(a) && ms <= x.ate(a)));
  return j ? { id: j.id, frase: j.frase(ano, mes) } : null;
}

/** Ano da janela "Obrigado por …": de 15/12 a 5/1. Em janeiro ela ainda fala do ano que acabou. */
export function anoDaRetrospectiva(agora: Date): number | null {
  const { ano, ms } = hojeEmBrasilia(agora);
  if (ms >= dia(ano, 12, 15)) return ano;
  return ms <= dia(ano, 1, 5) ? ano - 1 : null;
}
