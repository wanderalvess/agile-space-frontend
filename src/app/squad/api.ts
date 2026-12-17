import type {
  SquadConfig, SquadMetricsRollup, SquadIssueSnapshot, SquadMember,
  SquadMemberMetric, SquadDailySnapshot, SquadIssueWorklogCache
} from '@/lib/types';
import { authFetch } from '@/lib/auth-client';
import { cachedRead, invalidateReads } from '@/lib/read-cache';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

// O backend devolve o corpo de erro do Spring (`{message: "..."}`) pra exceções
// de negócio (ex: freio de segurança do sync abortando por segurança) — sem
// isso, o erro exibido na tela seria o JSON cru em vez da frase feita pra
// gente ler, exatamente o tipo de mensagem que o sync sempre teve o cuidado
// de produzir (ver SquadSyncService).
async function extractErrorMessage(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const json = JSON.parse(text);
    if (typeof json?.message === 'string' && json.message) return json.message;
  } catch {
    // corpo não é JSON — cai no fallback abaixo
  }
  if (res.status === 403) return 'Você não tem permissão para isso nesta squad.';
  return `Squad API error ${res.status}: ${text}`;
}

/** Erro da API da squad com o status HTTP à mão (404 não precisa mais ser adivinhado pelo texto da mensagem). */
export class SquadApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'SquadApiError';
    this.status = status;
  }
}

const isNotFound = (e: unknown) => e instanceof SquadApiError && e.status === 404;

// Raw backend shape for /api/squads/{squadId}/panels — deliberately NOT the
// rich `SquadPanel` type from '@/lib/types' (that one models the UI's JQL
// panel domain: chartType/groupBy/aggregateMetric/resultRows/etc). The
// backend entity only knows name/type/config(opaque TEXT)/visibility; the
// store is responsible for packing/unpacking the richer shape into `config`.
export interface SquadPanelRecord {
  id: string;
  squadId: string;
  ownerId: string;
  name: string;
  type: string;
  config: string;
  visibility: 'PRIVATE' | 'SQUAD';
  createdAt: string;
  updatedAt: string;
}

export type SquadPanelWritableFields = Pick<SquadPanelRecord, 'name' | 'type' | 'config' | 'visibility'>;

/** Chave do cache de leitura: as leituras da squad começam por `squad:<id>:`, para uma escrita apagar só as dela. */
export function squadReadKey(url: string): string {
  const m = /^\/squads\/([^/?]+)/.exec(url);
  return m ? `squad:${decodeURIComponent(m[1])}:${url}` : `other:${url}`;
}

/**
 * Leituras (GET) passam pelo cache curto (ver lib/read-cache): trocar de aba não repete a mesma leitura.
 * Qualquer escrita apaga o que está guardado da squad, para a tela seguinte ler o dado novo.
 */
async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const method = (options?.method ?? 'GET').toUpperCase();
  if (method === 'GET') return cachedRead<T>(squadReadKey(url), () => send<T>(url, options));
  try {
    return await send<T>(url, options);
  } finally {
    const key = squadReadKey(url);
    invalidateReads(key.startsWith('squad:') ? key.slice(0, key.indexOf(':', 6) + 1) : '');
  }
}

async function send<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new SquadApiError(res.status, await extractErrorMessage(res));
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const squadApi = {
  // ----- Squad Config -----
  async getSquad(squadId: string): Promise<SquadConfig | null> {
    // 204 = squad ainda não sincronizada (o 404 antigo continua aceito para servidor desatualizado).
    try { return (await req<SquadConfig | undefined>(`/squads/${encodeURIComponent(squadId)}`)) ?? null; }
    catch (e) { if (isNotFound(e)) return null; throw e; }
  },

  async saveSquad(squadId: string, data: Partial<SquadConfig>): Promise<SquadConfig> {
    return req<SquadConfig>(`/squads/${squadId}`, {
      method: 'POST',
      // O nome só vai quando foi informado: o servidor mantém o nome salvo (e só usa a chave quando a squad é nova).
      // Antes, qualquer gravação parcial mandava name = chave e trocava o nome de exibição da squad.
      body: JSON.stringify({
        ...data,
        id: squadId,
        ...((data.name || (data as any)?.squadName) ? { name: data.name || (data as any).squadName } : {})
      })
    });
  },

  // ----- Sync (motor roda no backend — ver SquadSyncService) -----
  async sync(squadId: string, forceFull?: boolean): Promise<void> {
    const qs = forceFull ? '?forceFull=true' : '';
    const res = await authFetch(`${API_BASE_URL}/squads/${squadId}/sync${qs}`, { method: 'POST' });
    invalidateReads(`squad:${squadId}:`);
    if (!res.ok) throw new Error(await extractErrorMessage(res));
  },

  async forceResyncSprint(squadId: string, sprintId: string): Promise<void> {
    const res = await authFetch(`${API_BASE_URL}/squads/${squadId}/force-resync-sprint?sprintId=${encodeURIComponent(sprintId)}`, { method: 'POST' });
    invalidateReads(`squad:${squadId}:`);
    if (!res.ok) throw new Error(await extractErrorMessage(res));
  },

  // ----- Metrics Rollup -----
  // Sem sprintId: o rollup da sprint ativa (ou o mais recente). Com sprintId: o daquela sprint (null se não existe).
  async getRollup(squadId: string, sprintId?: string): Promise<SquadMetricsRollup | null> {
    const qs = sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : '';
    try { return (await req<SquadMetricsRollup | undefined>(`/squads/${encodeURIComponent(squadId)}/rollup${qs}`)) ?? null; }
    catch (e) { if (isNotFound(e)) return null; throw e; }
  },

  async saveRollup(squadId: string, rollup: SquadMetricsRollup): Promise<SquadMetricsRollup> {
    return req<SquadMetricsRollup>(`/squads/${squadId}/rollup`, { method: 'POST', body: JSON.stringify({ ...rollup, squadId }) });
  },

  // ----- Issue Snapshots -----
  async getIssues(squadId: string, sprintId?: string): Promise<SquadIssueSnapshot[]> {
    const qs = sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : '';
    return req<SquadIssueSnapshot[]>(`/squads/${squadId}/issues${qs}`);
  },

  async getIssuesByAssignee(squadId: string, assigneeId: string): Promise<SquadIssueSnapshot[]> {
    return req<SquadIssueSnapshot[]>(`/squads/${squadId}/issues/by-assignee?assigneeId=${encodeURIComponent(assigneeId)}`);
  },

  async getIssueByKey(squadId: string, jiraKey: string): Promise<SquadIssueSnapshot | null> {
    try { return await req<SquadIssueSnapshot>(`/squads/${squadId}/issues/${encodeURIComponent(jiraKey)}`); }
    catch (e) { if (isNotFound(e)) return null; throw e; }
  },

  async batchUpsertIssues(squadId: string, snapshots: SquadIssueSnapshot[]): Promise<SquadIssueSnapshot[]> {
    const toStr = (v: any): string => {
      if (!v) return '';
      if (typeof v === 'string') return v;
      if (typeof v === 'number') return String(v);
      if (typeof v === 'object') {
        if (typeof v.value === 'string') return v.value;
        if (typeof v.name === 'string') return v.name;
        if (typeof v.key === 'string') return v.key;
        if (typeof v.id === 'string' || typeof v.id === 'number') return String(v.id);
        return '';
      }
      return '';
    };
    const toNum = (v: any): number => (typeof v === 'number' && !isNaN(v) ? v : (typeof v === 'string' && !isNaN(Number(v)) ? Number(v) : 0));
    const toBool = (v: any): boolean => Boolean(v);
    // orderIndex é 0-based — toNum coagiria undefined pra 0 e colidiria com a
    // primeira subtarefa de verdade (índice 0). null preserva "sem posição".
    const toOptNum = (v: any): number | null => (typeof v === 'number' && !isNaN(v) ? v : (typeof v === 'string' && v !== '' && !isNaN(Number(v)) ? Number(v) : null));

    const formatted = snapshots.map(s => {
      const issueKey = toStr(s.jiraKey || s.key || (s as any).jira_key);
      return {
        dbId: `${squadId}_${issueKey}`,
        squadId,
        jiraKey: issueKey,
        key: issueKey,
        title: toStr(s.title) || issueKey,
        type: toStr(s.type),
        isBug: toBool(s.isBug),
        status: toStr(s.status),
        statusCategory: toStr(s.statusCategory) || 'unknown',
        sprintId: toStr(s.sprintId),
        sprintName: toStr(s.sprintName),
        assigneeId: toStr(s.assigneeId),
        assigneeName: toStr(s.assigneeName),
        estimateSec: toNum(s.estimateSec),
        remainingSec: toNum(s.remainingSec),
        loggedSec: toNum(s.loggedSec),
        staleSinceDays: toNum(s.staleSinceDays),
        dueDate: toStr(s.dueDate),
        targetStart: toStr(s.targetStart),
        targetEnd: toStr(s.targetEnd),
        datesAreInferred: toBool(s.datesAreInferred),
        orderIndex: toOptNum(s.orderIndex),
        parentKey: toStr(s.parentKey),
        parentTitle: toStr(s.parentTitle),
        updatedAtJira: toStr(s.updatedAtJira),
        resolutionDate: toStr(s.resolutionDate),
        syncedAt: toStr(s.syncedAt),
      };
    });
    return req<SquadIssueSnapshot[]>(`/squads/${squadId}/issues/batch`, { method: 'POST', body: JSON.stringify(formatted) });
  },

  async batchDeleteIssues(squadId: string, keys: (string | { key?: string })[]): Promise<void> {
    const safeKeys = keys.map(k => (typeof k === 'string' ? k : (k && typeof k === 'object' && 'key' in k ? String(k.key) : ''))).filter(Boolean);
    return req<void>(`/squads/${squadId}/issues/batch`, { method: 'DELETE', body: JSON.stringify(safeKeys) });
  },

  // ----- Members -----
  async getMembers(squadId: string): Promise<SquadMember[]> {
    return req<SquadMember[]>(`/squads/${squadId}/members`);
  },

  async saveMember(squadId: string, jiraAccountId: string, data: Partial<SquadMember>): Promise<SquadMember> {
    return req<SquadMember>(`/squads/${squadId}/members/${encodeURIComponent(jiraAccountId)}`, {
      method: 'POST',
      body: JSON.stringify({ ...data, squadId, jiraAccountId }),
    });
  },

  async batchUpsertMembers(squadId: string, members: SquadMember[]): Promise<SquadMember[]> {
    const toStr = (v: any): string => (typeof v === 'string' ? v : (v != null && typeof v !== 'object' ? String(v) : ''));
    const toNum = (v: any): number => (typeof v === 'number' && !isNaN(v) ? v : (typeof v === 'string' && !isNaN(Number(v)) ? Number(v) : 0));

    const formatted = members.map(m => {
      const accountId = toStr(m.jiraAccountId);
      return {
        dbId: `${squadId}_${accountId}`,
        squadId,
        jiraAccountId: accountId,
        displayName: toStr(m.displayName) || accountId,
        email: toStr(m.email) || null,
        role: toStr(m.role) || null,
        capacityHoursPerDay: m.capacityHoursPerDay != null ? toNum(m.capacityHoursPerDay) : null,
        systemCalculatedCapacityHoursPerDay: m.systemCalculatedCapacityHoursPerDay != null ? toNum(m.systemCalculatedCapacityHoursPerDay) : null,
        calibrationNotes: toStr(m.calibrationNotes) || null,
        overrideType: toStr(m.overrideType) || null,
        claimedByUid: toStr(m.claimedByUid) || null,
        updatedAt: toStr(m.updatedAt) || new Date().toISOString(),
      };
    });
    return req<SquadMember[]>(`/squads/${squadId}/members/batch`, { method: 'POST', body: JSON.stringify(formatted) });
  },

  async deleteMember(squadId: string, jiraAccountId: string): Promise<void> {
    return req<void>(`/squads/${squadId}/members/${encodeURIComponent(jiraAccountId)}`, { method: 'DELETE' });
  },

  // ----- Member Metrics -----
  async getMemberMetrics(squadId: string): Promise<SquadMemberMetric[]> {
    return req<SquadMemberMetric[]>(`/squads/${squadId}/member-metrics`);
  },

  async batchUpsertMemberMetrics(squadId: string, metrics: SquadMemberMetric[]): Promise<SquadMemberMetric[]> {
    const toStr = (v: any): string => (typeof v === 'string' ? v : (v != null && typeof v !== 'object' ? String(v) : ''));
    const toNum = (v: any): number => (typeof v === 'number' && !isNaN(v) ? v : (typeof v === 'string' && !isNaN(Number(v)) ? Number(v) : 0));

    const formatted = metrics.map(m => {
      const aid = toStr(m.assigneeId);
      return {
        dbId: `${squadId}_${aid}`,
        squadId,
        assigneeId: aid,
        assigneeName: toStr(m.assigneeName) || aid,
        issuesInProgress: toNum(m.issuesInProgress),
        issuesCompleted: toNum(m.issuesCompleted),
        hoursLogged: toNum(m.hoursLogged),
        capacityHours: toNum(m.capacityHours),
        utilizationPct: toNum(m.utilizationPct),
        computedAt: toStr(m.computedAt) || new Date().toISOString(),
      };
    });
    return req<SquadMemberMetric[]>(`/squads/${squadId}/member-metrics/batch`, { method: 'POST', body: JSON.stringify(formatted) });
  },

  // ----- Daily Snapshots -----
  async getDailySnapshots(squadId: string, since?: string): Promise<SquadDailySnapshot[]> {
    const qs = since ? `?since=${encodeURIComponent(since)}` : '';
    return req<SquadDailySnapshot[]>(`/squads/${squadId}/daily-snapshots${qs}`);
  },

  async batchUpsertDailySnapshots(squadId: string, snapshots: SquadDailySnapshot[]): Promise<SquadDailySnapshot[]> {
    const toStr = (v: any): string => (typeof v === 'string' ? v : (v != null && typeof v !== 'object' ? String(v) : ''));
    const toNum = (v: any): number => (typeof v === 'number' && !isNaN(v) ? v : (typeof v === 'string' && !isNaN(Number(v)) ? Number(v) : 0));

    const formatted = snapshots.map(s => {
      const dateStr = toStr(s.snapshotDate);
      return {
        dbId: `${squadId}_${dateStr}`,
        squadId,
        snapshotDate: dateStr,
        doneIssues: toNum(s.doneIssues),
        inProgressIssues: toNum(s.inProgressIssues),
        totalIssues: toNum(s.totalIssues),
        bugIssues: toNum(s.bugIssues),
        staleIssues: toNum(s.staleIssues),
        loggedSec: toNum(s.loggedSec),
        syncedAt: toStr(s.syncedAt),
      };
    });
    return req<SquadDailySnapshot[]>(`/squads/${squadId}/daily-snapshots/batch`, { method: 'POST', body: JSON.stringify(formatted) });
  },

  // ----- Worklog Cache -----
  async getWorklogCache(squadId: string, sprintId?: string): Promise<SquadIssueWorklogCache[]> {
    const qs = sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : '';
    return req<SquadIssueWorklogCache[]>(`/squads/${squadId}/worklog-cache${qs}`);
  },

  async batchUpsertWorklogCache(squadId: string, entries: SquadIssueWorklogCache[]): Promise<SquadIssueWorklogCache[]> {
    const toStr = (v: any): string => (typeof v === 'string' ? v : (v != null && typeof v !== 'object' ? String(v) : ''));

    const formatted = entries.map(e => {
      const issueKey = toStr(e.jiraKey || (e as any).key || (e as any).jira_key);
      return {
        dbId: `${squadId}_${issueKey}`,
        squadId,
        jiraKey: issueKey,
        key: issueKey,
        sprintId: toStr(e.sprintId),
        updatedAtJira: toStr(e.updatedAtJira),
        syncedAt: toStr(e.syncedAt),
        worklogByAuthor: e.worklogByAuthor || {},
        worklogAuthorNames: e.worklogAuthorNames || {},
      };
    });
    return req<SquadIssueWorklogCache[]>(`/squads/${squadId}/worklog-cache/batch`, { method: 'POST', body: JSON.stringify(formatted) });
  },

  async deleteWorklogCacheEntry(squadId: string, jiraKey: string): Promise<void> {
    return req<void>(`/squads/${squadId}/worklog-cache/${encodeURIComponent(jiraKey)}`, { method: 'DELETE' });
  },

  // ----- Panels (ad-hoc JQL dashboard widgets) -----
  // Shape mirrors the backend entity 1:1 — `config` is an opaque TEXT/JSON
  // blob the caller owns (see useSquadPanelsStore for the rich domain shape
  // it packs in/out of that string). `ownerId` is never sent on create; the
  // backend stamps it from the JWT.
  async listPanels(squadId: string): Promise<SquadPanelRecord[]> {
    return req<SquadPanelRecord[]>(`/squads/${squadId}/panels`);
  },

  async createPanel(squadId: string, data: SquadPanelWritableFields): Promise<SquadPanelRecord> {
    return req<SquadPanelRecord>(`/squads/${squadId}/panels`, { method: 'POST', body: JSON.stringify(data) });
  },

  async updatePanel(squadId: string, panelId: string, data: Partial<SquadPanelWritableFields>): Promise<SquadPanelRecord> {
    return req<SquadPanelRecord>(`/squads/${squadId}/panels/${panelId}`, { method: 'PUT', body: JSON.stringify(data) });
  },

  async deletePanel(squadId: string, panelId: string): Promise<void> {
    return req<void>(`/squads/${squadId}/panels/${panelId}`, { method: 'DELETE' });
  },

  // ----- Person Config (papel DEV/QA + capacidade por fase, com herança de sprint
  // anterior -> default global do squad — ver SquadCapacityService) -----
  async getPersonConfig(squadId: string, jiraAccountId: string, sprintId?: string): Promise<ResolvedPersonConfig> {
    const qs = sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : '';
    return req<ResolvedPersonConfig>(`/squads/${squadId}/person-config/${encodeURIComponent(jiraAccountId)}${qs}`);
  },

  async savePersonConfig(
    squadId: string,
    jiraAccountId: string,
    sprintId: string | undefined,
    updates: Partial<Pick<ResolvedPersonConfig, 'papel' | 'diasCodificacaoTeste' | 'diasRegressivo' | 'horasProdutivas'>>
  ): Promise<void> {
    const qs = sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : '';
    await req<unknown>(`/squads/${squadId}/person-config/${encodeURIComponent(jiraAccountId)}${qs}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },
};

export interface TeamCandidate {
  userId: string;
  name: string;
  email: string;
}

// Pessoas do time: adicionar, trocar o papel e remover. O servidor só aceita Agile Master/People Lead da squad (ou admin),
// não deixa tirar a última liderança e audita cada ação.
export const teamApi = {
  async canManage(squadId: string): Promise<boolean> {
    const r = await req<{ canManage: boolean }>(`/squads/${encodeURIComponent(squadId)}/team/can-manage`);
    return !!r.canManage;
  },

  searchCandidates(squadId: string, q: string): Promise<TeamCandidate[]> {
    return req<TeamCandidate[]>(`/squads/${encodeURIComponent(squadId)}/team/candidates?q=${encodeURIComponent(q)}`);
  },

  addMember(squadId: string, body: { userId?: string; email?: string; displayName?: string; roleName: string }): Promise<SquadMember> {
    return req<SquadMember>(`/squads/${encodeURIComponent(squadId)}/team/members`, { method: 'POST', body: JSON.stringify(body) });
  },

  changeRole(squadId: string, jiraAccountId: string, roleName: string): Promise<SquadMember> {
    return req<SquadMember>(`/squads/${encodeURIComponent(squadId)}/team/members/${encodeURIComponent(jiraAccountId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ roleName }),
    });
  },

  removeMember(squadId: string, jiraAccountId: string): Promise<void> {
    return req<void>(`/squads/${encodeURIComponent(squadId)}/team/members/${encodeURIComponent(jiraAccountId)}`, { method: 'DELETE' });
  },

  /** Junta duas linhas do time que são a mesma pessoa (só a liderança). `choices`: de qual linha vem cada campo. */
  unifyMembers(squadId: string, body: UnifyMembersBody): Promise<SquadMember> {
    return req<SquadMember>(`/squads/${encodeURIComponent(squadId)}/team/members/unify`, { method: 'POST', body: JSON.stringify(body) });
  },
};

export type UnifyChoice = 'keep' | 'drop';
export interface UnifyMembersBody {
  keepId: string;
  dropId: string;
  choices: { role: UnifyChoice; hours: UnifyChoice; access: UnifyChoice; email: UnifyChoice };
}

// Espelha SquadCapacityService.ResolvedPersonConfig no backend.
export interface ResolvedPersonConfig {
  jiraAccountId: string;
  papel: string;
  diasCodificacaoTeste: number;
  diasRegressivo: number;
  horasProdutivas: number;
  papelInherited: boolean;
  diasCodificacaoTesteInherited: boolean;
  diasRegressivoInherited: boolean;
  horasProdutivasInherited: boolean;
  papelSource: string | null;
  diasCodificacaoTesteSource: string | null;
  diasRegressivoSource: string | null;
  horasProdutivasSource: string | null;
}
