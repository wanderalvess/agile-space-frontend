/** Próxima sprint do quadro no Jira: horas alocadas por papel e por pessoa (só leitura, só liderança). */

export interface ProximaSprintPessoa {
  nome: string;
  horas: number;
  itens: number;
  /** Horas que a pessoa tem no período da sprint; nulo sem datas ou fora do time. */
  capacidadeH: number | null;
  cargaPct: number | null;
  sinal: string | null;
  cap: ProximaSprintCap | null;
}

/** De onde veio a capacidade da pessoa: preenchida para esta sprint, herdada de uma anterior ou calculada pelo calendário. */
export interface ProximaSprintCap {
  contaId: string;
  origem: 'informada' | 'herdada' | 'calculada';
  diasCodTeste: number | null;
  diasRegressivo: number | null;
  horasPorDia: number | null;
}

export const ORIGEM_TEXT: Record<ProximaSprintCap['origem'], string> = {
  informada: 'preenchida',
  herdada: 'da sprint anterior',
  calculada: 'calculada pelo calendário',
};

/** Capacidade que o formulário mostra enquanto a pessoa digita: (dias de codificação/teste + de regressivo) x horas por dia. */
export function capacityPreview(diasCod: number, diasReg: number, horasDia: number): number {
  return Math.round((diasCod + diasReg) * horasDia * 10) / 10;
}

/** Entrada de texto (aceita vírgula) -> número dentro do limite, ou nulo se inválida. */
export function parseField(text: string, max: number): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= max ? n : null;
}

export interface ProximaSprintPapel {
  papel: string;
  pessoas: number;
  horas: number;
  itens: number;
  semEstimativa: number;
  capacidadeH: number | null;
  cargaPct: number | null;
  detalhe: ProximaSprintPessoa[];
}

export interface ProximaSprintItem {
  chave: string;
  titulo: string;
  tipo: string;
  status: string;
  concluido: boolean;
  responsavel: string | null;
  papel: string;
  horas: number | null;
}

export interface ProximaSprintData {
  encontrada: boolean;
  sprint: { id: string; nome: string | null; inicio: string | null; fim: string | null; objetivo: string | null } | null;
  horasTotais: number;
  itensTotais: number;
  itensSemEstimativa: number;
  itensSemResponsavel: number;
  capacidadeH: number | null;
  cargaPct: number | null;
  diasUteis: number | null;
  papeis: ProximaSprintPapel[];
  itens: ProximaSprintItem[];
  truncado: boolean;
}

/** "2026-12-21" -> "21/12"; data ausente ou fora do padrão vira texto vazio. */
export function shortDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}` : '';
}

/** Período da sprint em uma frase; sem datas no Jira, diz isso em vez de inventar. */
export function sprintPeriod(s: NonNullable<ProximaSprintData['sprint']>): string {
  const a = shortDate(s.inicio);
  const b = shortDate(s.fim);
  return a && b ? `${a} a ${b}` : 'sem datas definidas no Jira';
}

export function hoursText(h: number): string {
  return `${String(Math.round(h * 10) / 10).replace('.', ',')} h`;
}

/** Texto da carga: o sinal nunca é só cor. */
export function loadText(carga: number | null): string {
  return carga === null ? '—' : `${String(Math.round(carga)).replace('.', ',')}%`;
}

/** Quanto cabe a mais (positivo) ou falta de espaço (negativo), em horas, para o texto "cabe" / "passa". */
export function fitText(horas: number, capacidade: number | null): string {
  if (capacidade === null) return '';
  const diff = Math.round((capacidade - horas) * 10) / 10;
  if (diff >= 0) return `cabe, sobram ${hoursText(diff)}`;
  return `não cabe, passam ${hoursText(-diff)}`;
}
