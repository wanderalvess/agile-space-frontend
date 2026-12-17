/** Próxima sprint do quadro no Jira: horas alocadas por papel e por pessoa (só leitura, só liderança). */

export interface ProximaSprintPessoa {
  nome: string;
  horas: number;
  itens: number;
}

export interface ProximaSprintPapel {
  papel: string;
  pessoas: number;
  horas: number;
  itens: number;
  semEstimativa: number;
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
