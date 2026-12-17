/** Avisos pessoais ("Meu espaço › Notificações"): lembrete de horas, itens parados e resumo semanal. */

export type PersonalAlertType = 'LEMBRETE_HORAS' | 'MEUS_PARADOS' | 'RESUMO_SEMANAL';

export interface PersonalAlert {
  tipo: PersonalAlertType;
  titulo: string;
  descricao: string;
  ativo: boolean;
  hora: string;
  diaSemana: number | null;
  limiteDias: number | null;
  contaJiraCadastrada: boolean;
  ultimoEnvioEm: string | null;
  ultimoResultado: string | null;
  proximoEnvioEm: string | null;
}

export interface PersonalAlertTest {
  enviado: boolean;
  texto: string;
  canais: string;
}

export const WEEKDAYS: readonly { value: number; label: string }[] = [
  { value: 1, label: 'Segunda' }, { value: 2, label: 'Terça' }, { value: 3, label: 'Quarta' },
  { value: 4, label: 'Quinta' }, { value: 5, label: 'Sexta' },
];

export interface AlertDraft {
  hora: string;
  diaSemana: number;
  limiteDias: string;
}

export function draftOf(a: PersonalAlert): AlertDraft {
  return { hora: a.hora, diaSemana: a.diaSemana ?? 5, limiteDias: String(a.limiteDias ?? 3) };
}

/** O rascunho difere do que está salvo? Só o que o tipo usa conta. */
export function isDirty(a: PersonalAlert, d: AlertDraft): boolean {
  if (d.hora !== a.hora) return true;
  if (a.tipo === 'RESUMO_SEMANAL' && d.diaSemana !== (a.diaSemana ?? 5)) return true;
  if (a.tipo === 'MEUS_PARADOS' && d.limiteDias !== String(a.limiteDias ?? 3)) return true;
  return false;
}

export function validDraft(a: PersonalAlert, d: AlertDraft): boolean {
  if (!/^\d{2}:\d{2}$/.test(d.hora)) return false;
  if (a.tipo === 'MEUS_PARADOS') {
    const n = Number(d.limiteDias);
    return Number.isInteger(n) && n >= 1 && n <= 30;
  }
  return true;
}

/** Uma frase do que está valendo hoje, para a pessoa saber o que escolheu sem abrir a configuração. */
export function summaryOf(a: PersonalAlert): string {
  const dia = WEEKDAYS.find((w) => w.value === a.diaSemana)?.label.toLowerCase();
  if (a.tipo === 'RESUMO_SEMANAL') return `Toda ${dia ?? 'sexta'} às ${a.hora}.`;
  if (a.tipo === 'MEUS_PARADOS') return `Em dia útil às ${a.hora}, a partir de ${a.limiteDias ?? 3} dias parado.`;
  return `Em dia útil às ${a.hora}.`;
}

/** "2026-12-18T12:30:00Z" -> "18/12 às 09:30" no fuso de São Paulo. */
export function nextText(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('day')}/${get('month')} às ${get('hour')}:${get('minute')}`;
}
