/**
 * Textos do cabeçalho da squad: a linha da sprint ("Sprint 12 · 01/12 a 15/12 · dia 3 de 10") e o estado da
 * sincronização ("Sincronizado há 12 h"). Funções puras, com `now` injetável, para o teste cobrir sem montar a tela.
 */
import { formatShortDate, sprintTimeProgress } from './squad-metrics';

/** Aviso que a sincronização do cabeçalho dá à janela, para telas com dados próprios (o Quadro) recarregarem. */
export const SQUAD_SYNCED_EVENT = 'squad:synced';

/** "Sprint {nome} · {início} a {fim} · dia N de M". Sem datas, só o nome; sem nome nem datas, vazio. */
export function sprintHeaderLine(input: {
  sprintName?: string | null;
  start?: string | null;
  end?: string | null;
  now?: Date;
  /** Dias úteis do servidor (com feriados da squad), de `sprintDays`: quando vierem, valem no lugar da conta local. */
  days?: { total: number; remaining: number } | null;
}): string {
  const name = (input.sprintName ?? '').trim();
  const parts: string[] = [];
  if (name) parts.push(/^sprint\b/i.test(name) ? name : `Sprint ${name}`);
  const from = formatShortDate(input.start);
  const to = formatShortDate(input.end);
  if (from && to) parts.push(`${from} a ${to}`);
  const progress = input.days ?? sprintTimeProgress(input.start, input.end, input.now);
  const startsAt = input.start ? new Date(`${input.start.slice(0, 10)}T00:00:00`) : null;
  const today = input.now ?? new Date();
  const started = !startsAt || Number.isNaN(startsAt.getTime()) || new Date(today.getFullYear(), today.getMonth(), today.getDate()) >= startsAt;
  if (progress && started) {
    const day = progress.remaining === 0 ? progress.total : progress.total - progress.remaining + 1;
    if (day >= 1) parts.push(`dia ${Math.min(day, progress.total)} de ${progress.total}`);
  }
  return parts.join(' · ');
}

/** "Sincronizado há 12 h"; sem data (ou inválida), "ainda não sincronizado com o Jira". */
export function syncedLabel(lastSyncAt: string | null | undefined, now: Date = new Date()): string {
  const never = 'ainda não sincronizado com o Jira';
  if (!lastSyncAt) return never;
  const at = new Date(lastSyncAt).getTime();
  if (Number.isNaN(at)) return never;
  const minutes = Math.max(0, Math.floor((now.getTime() - at) / 60_000));
  if (minutes < 1) return 'Sincronizado agora';
  if (minutes < 60) return `Sincronizado há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Sincronizado há ${hours} h`;
  return `Sincronizado há ${Math.floor(hours / 24)} d`;
}
