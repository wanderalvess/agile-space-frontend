/**
 * Cockpit da sprint: o veredito, as ações e os critérios vêm prontos do servidor (regra fixa, nunca IA, tudo em
 * horas). Aqui ficam só os tipos da resposta e os rótulos de estado.
 */

export type CockpitState = 'ok' | 'atencao' | 'critico' | 'sem-dado';

export interface CockpitCriterio {
  id: string;
  titulo: string;
  estado: CockpitState;
  valor: number | null;
  unidade: string;
  detalhe: string;
  variacaoOntem: number | null;
  limites: string;
}

export interface CockpitAcao {
  /** Estável enquanto a causa existe (ex.: "impedimento:ABC-1"); o aviso diário usa para saber o que é novo. */
  id?: string | null;
  texto: string;
  porque: string;
  quem: string;
  /** Tela do portal onde se resolve (ex.: discrepâncias filtradas), quando há. */
  link?: string | null;
}

export interface CockpitSaude {
  estado: CockpitState;
  titulo: string;
  diagnostico: string[];
  acoes: CockpitAcao[];
  /** Ações que ficaram fora das mostradas (o servidor mostra até 5). */
  acoesOcultas?: number;
}

export interface CockpitPessoa {
  nome: string;
  papel: string | null;
  horasLancadas: number | null;
  horasEsperadas: number | null;
  cargaPercentual: number | null;
  emAndamento: number;
  sinal: string | null;
  /** Chave da pessoa no roster (para listar os itens dela). Servidores antigos não mandam. */
  contaId?: string | null;
  itensConcluidos?: number;
  itensAFazer?: number;
  horasEstimadas?: number | null;
  horasRestantes?: number | null;
}

/** Um papel inteiro na sprint (só liderança): horas, itens e carga somados das pessoas do papel. */
export interface CockpitPapel {
  papel: string;
  pessoas: number;
  horasLancadas: number | null;
  horasEsperadas: number | null;
  aderenciaPct: number | null;
  itensConcluidos: number;
  itensEmAndamento: number;
  itensAFazer: number;
  horasEstimadas: number | null;
  horasRestantes: number | null;
  cargaPercentual: number | null;
}

export interface CockpitData {
  squadId: string;
  sprintId: string | null;
  sprintNome: string | null;
  diaUtilAtual: number;
  diasUteisTotal: number;
  lideranca: boolean;
  saude: CockpitSaude;
  criterios: CockpitCriterio[];
  pessoas?: CockpitPessoa[];
  papeis?: CockpitPapel[];
}

/** Estado em palavras: a cor nunca é o único sinal. */
export const COCKPIT_STATE_LABEL: Record<CockpitState, string> = {
  ok: 'No rumo',
  atencao: 'Atenção',
  critico: 'Crítica',
  'sem-dado': 'Sem dado',
};

/** O veredito é da sprint: "Crítica"; o critério é de um número: "Crítico". */
export const COCKPIT_CRITERION_LABEL: Record<CockpitState, string> = {
  ok: 'no rumo',
  atencao: 'atenção',
  critico: 'crítico',
  'sem-dado': 'sem dado',
};

/** Variação desde ontem em texto curto; null quando o servidor não tem como comparar. */
export function variationText(value: number | null, unit: string): string | null {
  if (value === null || value === undefined) return null;
  if (value === 0) return 'igual a ontem';
  const n = Math.round(Math.abs(value) * 10) / 10;
  const text = String(n).replace('.', ',');
  return `${value > 0 ? '+' : '−'}${text}${unit === '%' ? ' pontos' : unit === 'h' ? ' h' : ''} desde ontem`;
}

/** Valor do critério para o cartão, com a unidade que o servidor mandou. */
export function criterionValue(c: CockpitCriterio): string {
  if (c.valor === null || c.valor === undefined) return '—';
  const text = String(Math.round(c.valor * 10) / 10).replace('.', ',');
  if (c.unidade === '%') return `${text}%`;
  if (c.unidade === 'h') return `${text} h`;
  return text;
}
