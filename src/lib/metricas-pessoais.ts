/** Contrato das métricas "O que está comigo?" e "Estamos estimando bem?" (calculadas no servidor). */

export interface MeuItem {
  chave: string;
  titulo: string;
  tipo: string | null;
  status: string | null;
  /** `new` (a fazer), `indeterminate` (em andamento) ou `done`. */
  categoria: string | null;
  estimativaHoras: number | null;
  restanteHoras: number | null;
  lancadoHoras: number | null;
  /** Títulos das discrepâncias do item (ex.: "Sem estimativa"). */
  foraDoNormal: string[];
}

export interface MeuTrabalho {
  sprintId: string | null;
  sprintNome: string | null;
  contaJiraCadastrada: boolean;
  /** Falso para quem não lança horas (PO, AM, PL, SME): sem carga nem horas lançadas. */
  temHoras: boolean;
  aFazer: number;
  emAndamento: number;
  concluidos: number;
  horasLancadas: number | null;
  horasRestantes: number | null;
  horasLivres: number | null;
  cargaPercentual: number | null;
  sinal: 'sobrecarga' | 'carga alta' | 'no ritmo' | 'folga' | null;
  diasUteisRestantes: number;
  itens: MeuItem[];
  leitura: string;
}

export interface PrecisaoPorTipo {
  tipo: string;
  itens: number;
  estimadoHoras: number | null;
  lancadoHoras: number | null;
  razaoPercentual: number | null;
}

export interface PrecisaoDesvio {
  chave: string;
  titulo: string;
  tipo: string | null;
  estimadoHoras: number;
  lancadoHoras: number;
  razaoPercentual: number;
}

export interface Precisao {
  sprintId: string | null;
  sprintNome: string | null;
  geradoEm: string;
  concluidos: number;
  considerados: number;
  semHorasLancadas: number;
  semEstimativa: number;
  estimadoHoras: number | null;
  lancadoHoras: number | null;
  razaoPercentual: number | null;
  noAlvo: number;
  acima: number;
  abaixo: number;
  amostraSuficiente: boolean;
  porTipo: PrecisaoPorTipo[];
  maioresDesvios: PrecisaoDesvio[];
  leitura: string;
}

/** Texto curto de 1,5 -> "1,5 h"; nulo vira travessão (nunca um falso zero). */
export function fmtHoras(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10).replace('.', ',')} h`;
}

export function fmtPct(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10).replace('.', ',')}%`;
}
