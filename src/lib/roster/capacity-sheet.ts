import type { SquadMember } from '@/lib/types';
import { MAX_DAILY_HOURS } from './constants';
import { normalizeText, realHoursOf, systemHoursOf, type CapacityRule } from './calc';
import { csvDocument, csvLine, parseCsv, type CsvDelimiter } from './csv';
import { formatHours, parseDecimal } from './numbers';
import { SEM_PAPEL, canonicalRoleName } from '@/lib/roles';

/**
 * Planilha de cargas já calculadas (Pessoas › Capacidade). Seis colunas, nesta ordem:
 * A ID da conta Jira · B E-mail · C Nome · D Papel · E Horas por dia · F Observação.
 *
 * A pessoa é casada SÓ pela conta do Jira ou pelo e-mail. O nome (C) e o papel (D) são só para quem lê a planilha:
 * nunca casam ninguém e nunca são gravados. A importação não cria ninguém.
 */
export const CAPACITY_SHEET_HEADERS = ['ID da conta Jira', 'E-mail', 'Nome', 'Papel', 'Horas por dia', 'Observação'] as const;

type Field = 'id' | 'email' | 'name' | 'role' | 'hours' | 'notes';

const POSITION: Record<Field, number> = { id: 0, email: 1, name: 2, role: 3, hours: 4, notes: 5 };

const ALIASES: Record<Field, string[]> = {
  id: ['idcontajira', 'jiraaccountid', 'idconta', 'accountid', 'idjira'],
  email: ['email', 'emailcorporativo'],
  name: ['nome', 'name', 'displayname'],
  role: ['papel', 'funcao', 'cargo', 'role'],
  hours: ['horaspordia', 'horasdia', 'horasreais', 'horas', 'capacidade'],
  notes: ['observacao', 'observacoes', 'notas', 'notes'],
};

const normHeader = (h: string) => normalizeText(h).replace(/[^a-z0-9]/g, '');

/** Colunas pelo cabeçalho (qualquer ordem); sem cabeçalho reconhecível vale a ordem A–F do modelo. */
function mapColumns(header: string[]): Record<Field, number> {
  const normalized = header.map(normHeader);
  const found: Partial<Record<Field, number>> = {};
  (Object.keys(ALIASES) as Field[]).forEach((f) => {
    const i = normalized.findIndex((h) => ALIASES[f].includes(h));
    if (i >= 0) found[f] = i;
  });
  // Só confia no cabeçalho quando ele diz onde está a pessoa (conta ou e-mail) e as horas.
  const usable = (found.id !== undefined || found.email !== undefined) && found.hours !== undefined;
  return usable ? { ...POSITION, ...found } as Record<Field, number> : { ...POSITION };
}

export type SheetRowStatus = 'changed' | 'unchanged' | 'invalid' | 'notFound' | 'duplicate';

export const SHEET_STATUS_LABEL: Record<SheetRowStatus, string> = {
  changed: 'Alterada',
  unchanged: 'Sem mudança',
  invalid: 'Valor inválido',
  notFound: 'Não encontrada',
  duplicate: 'Duplicada no time',
};

export interface SheetRow {
  /** Linha no arquivo (1 = cabeçalho). */
  line: number;
  jiraAccountId: string;
  email: string;
  name: string;
  role: string;
  hoursText: string;
  notes: string;
  status: SheetRowStatus;
  /** Por que a linha não grava (só nas que não são "Alterada" nem "Sem mudança"). */
  reason?: string;
  member?: SquadMember;
  currentHours?: number;
  newHours?: number;
  /** A planilha traz observação diferente da gravada. */
  notesChanged?: boolean;
}

export interface SheetParseResult {
  delimiter: CsvDelimiter;
  rows: SheetRow[];
  /** Linhas totalmente em branco, que não contam. */
  blank: number;
}

const lower = (s: string | undefined | null) => (s || '').trim().toLowerCase();

/** Quem do time a linha aponta, só por conta do Jira ou e-mail (sem caixa). Mais de uma pessoa = duplicada. */
export function candidatesFor(members: SquadMember[], id: string, email: string): SquadMember[] {
  const i = lower(id);
  const e = lower(email);
  const out: SquadMember[] = [];
  for (const m of members) {
    const hitId = !!i && lower(m.jiraAccountId) === i;
    const hitEmail = !!e && lower(m.email) === e;
    if ((hitId || hitEmail) && !out.includes(m)) out.push(m);
  }
  return out;
}

/** Lê a planilha e classifica cada linha. `null` quando não há cabeçalho e ao menos uma linha de dados. */
export function parseCapacitySheet(text: string, members: SquadMember[], rule: CapacityRule): SheetParseResult | null {
  const { delimiter, rows: lines } = parseCsv(text);
  if (lines.length < 2) return null;
  const col = mapColumns(lines[0]);
  const cell = (cols: string[], f: Field) => (cols[col[f]] ?? '').trim();

  const rows: SheetRow[] = [];
  let blank = 0;
  const seen = new Map<string, number>(); // dbId/conta da pessoa -> linha em que apareceu primeiro

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    const id = cell(cols, 'id');
    const email = cell(cols, 'email');
    const name = cell(cols, 'name');
    const role = cell(cols, 'role');
    const hoursText = cell(cols, 'hours');
    const notes = cell(cols, 'notes');
    if (!id && !email && !name && !role && !hoursText && !notes) {
      blank++;
      continue;
    }
    const base: SheetRow = { line: i + 1, jiraAccountId: id, email, name, role, hoursText, notes, status: 'notFound' };

    if (!id && !email) {
      rows.push({ ...base, status: 'notFound', reason: 'Sem ID da conta Jira nem e-mail: o nome sozinho não identifica ninguém.' });
      continue;
    }
    const found = candidatesFor(members, id, email);
    if (found.length === 0) {
      rows.push({ ...base, status: 'notFound', reason: 'Nenhuma pessoa do time com esta conta do Jira ou e-mail. A importação não cria ninguém.' });
      continue;
    }
    if (found.length > 1) {
      rows.push({ ...base, status: 'duplicate', reason: `A linha aponta para ${found.length} pessoas do time. Unifique-as em Pessoas › Time e importe de novo.` });
      continue;
    }
    const member = found[0];
    const hours = parseDecimal(hoursText);
    if (!(Number.isFinite(hours) && hours >= 0 && hours <= MAX_DAILY_HOURS)) {
      rows.push({ ...base, member, status: 'invalid', reason: hoursText ? `"${hoursText}" não é um valor entre 0 e ${MAX_DAILY_HOURS} horas por dia.` : 'Horas por dia em branco.' });
      continue;
    }
    const first = seen.get(member.jiraAccountId);
    if (first !== undefined) {
      rows.push({ ...base, member, status: 'invalid', reason: `Esta pessoa já veio na linha ${first}; só a primeira vale.` });
      continue;
    }
    seen.set(member.jiraAccountId, i + 1);

    const current = realHoursOf(member, rule.baseHours);
    const notesChanged = !!notes && notes !== (member.calibrationNotes || '');
    const changed = hours !== current || notesChanged;
    rows.push({
      ...base,
      member,
      currentHours: current,
      newHours: hours,
      notesChanged,
      status: changed ? 'changed' : 'unchanged',
    });
  }
  return { delimiter, rows, blank };
}

export function countByStatus(rows: SheetRow[]): Record<SheetRowStatus, number> {
  const out: Record<SheetRowStatus, number> = { changed: 0, unchanged: 0, invalid: 0, notFound: 0, duplicate: 0 };
  rows.forEach((r) => { out[r.status]++; });
  return out;
}

/** O que vai para o servidor: só as linhas "Alterada", sobre o cadastro atual da pessoa (papel, e-mail e vínculo não mudam). */
export function buildSheetWrites(rows: SheetRow[], rule: CapacityRule, now: Date = new Date()): SquadMember[] {
  return rows
    .filter((r) => r.status === 'changed' && r.member && r.newHours !== undefined)
    .map((r) => {
      const m = r.member as SquadMember;
      return {
        ...m,
        capacityHoursPerDay: r.newHours,
        systemCalculatedCapacityHoursPerDay: systemHoursOf(m, rule),
        calibrationNotes: r.notes || m.calibrationNotes || '',
        overrideType: 'IMPORTED_EXCEL',
        updatedAt: now.toISOString(),
      };
    });
}

/** Papel como a planilha o mostra: o catálogo, ou "Sem papel definido" para quem só veio do Jira. */
export function sheetRoleOf(m: SquadMember): string {
  return m.inTeam === false ? SEM_PAPEL : canonicalRoleName(m.role);
}

/** Exportação: todo o time (inclusive PL, PO, SME e Agile Master), no mesmo formato do modelo, com as horas reais. */
export function buildCapacitySheetCsv(members: SquadMember[], rule: CapacityRule): string {
  const lines = members.map((m) =>
    csvLine([m.jiraAccountId, m.email || '', m.displayName, sheetRoleOf(m), formatHours(realHoursOf(m, rule.baseHours)), m.calibrationNotes || ''], ';')
  );
  return csvDocument([csvLine([...CAPACITY_SHEET_HEADERS], ';'), ...lines]);
}

/** Modelo para baixar: ponto e vírgula e vírgula decimal, como o Excel em português abre e salva. */
export function buildCapacityTemplateCsv(): string {
  const d: CsvDelimiter = ';';
  return csvDocument([
    csvLine([...CAPACITY_SHEET_HEADERS], d),
    csvLine(['ana.souza', 'ana.souza@empresa.com', 'Ana Souza', 'Developer', '5,5', ''], d),
    csvLine(['bruno.lima', 'bruno.lima@empresa.com', 'Bruno Lima', 'QA', '6', 'Meio período às sextas'], d),
  ]);
}
