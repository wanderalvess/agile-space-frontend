/** Foto da sprint (início × fim): o servidor tira as fotos e compara; aqui só o formato e o texto. */

export interface PhotoLine {
  key: string;
  title: string | null;
  type: string | null;
  assignee: string | null;
  status: string | null;
  estimateSec: number | null;
}

export interface PhotoChange {
  key: string;
  title: string | null;
  type: string | null;
  assignee: string | null;
  fromSec: number | null;
  toSec: number | null;
}

export interface PhotoTotals {
  count: number;
  estimateSec: number;
}

export interface PhotoDiff {
  added: PhotoLine[];
  removed: PhotoLine[];
  changed: PhotoChange[];
  addedSec: number;
  removedSec: number;
  changedNetSec: number;
  deliveredFromStart: PhotoTotals;
  deliveredAdded: PhotoTotals;
}

export interface SprintPhotoComparison {
  sprintId: string;
  sprintName: string | null;
  sprintStart: string | null;
  sprintEnd: string | null;
  active: boolean;
  startAt: string;
  endAt: string | null;
  /** "FIM" = foto do último dia; "AGORA" = sprint ativa ainda sem foto do fim; null = sprint encerrada sem foto do fim. */
  endKind: 'FIM' | 'AGORA' | null;
  start: PhotoTotals;
  end: PhotoTotals | null;
  diff: PhotoDiff | null;
}

const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** 21600 segundos viram "6 h"; sem estimativa vira "sem estimativa". */
export function hoursLabel(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || sec <= 0) return 'sem estimativa';
  return `${nf.format(sec / 3600)} h`;
}

/** Itens e horas de um tipo (Tarefa, Bug...), para ver de que tipo é o que entrou ou saiu. */
export interface TypeTotal {
  type: string;
  count: number;
  estimateSec: number;
}

/** Agrupa por tipo, somando itens e horas; sem tipo vira "Sem tipo". Maior total de horas primeiro, depois nome. */
export function totalsByType(lines: ReadonlyArray<Pick<PhotoLine, 'type' | 'estimateSec'>>): TypeTotal[] {
  const map = new Map<string, TypeTotal>();
  for (const l of lines) {
    const type = l.type?.trim() || 'Sem tipo';
    const t = map.get(type) ?? { type, count: 0, estimateSec: 0 };
    t.count += 1;
    t.estimateSec += l.estimateSec ?? 0;
    map.set(type, t);
  }
  return [...map.values()].sort((a, b) => b.estimateSec - a.estimateSec || a.type.localeCompare(b.type, 'pt-BR'));
}

/** "+3 h", "−4 h", "0 h": a diferença sempre com sinal. */
export function signedHours(sec: number): string {
  if (sec === 0) return '0 h';
  return `${sec > 0 ? '+' : '−'}${nf.format(Math.abs(sec) / 3600)} h`;
}

/** "6 h → 9 h". */
export function changeLabel(c: Pick<PhotoChange, 'fromSec' | 'toSec'>): string {
  return `${hoursLabel(c.fromSec)} → ${hoursLabel(c.toSec)}`;
}

/** "18/12 às 09:30" no fuso de São Paulo; vazio se a data não é válida. */
export function photoMoment(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '';
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(t));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')} às ${get('hour')}:${get('minute')}`;
}
