import { authFetch } from '@/lib/auth-client';
import type {
  ControlChart, CumulativeFlow, EpicOption, ScopeReport, SprintComparison, SprintOption, SprintProgress, SprintReport, Velocity, VersionOption,
} from '@/lib/jira-reports';
import { SquadApiError } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  if (!res.ok) {
    let message = 'Não foi possível carregar o relatório.';
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new SquadApiError(res.status, message);
  }
  return res.json();
}

function reportUrl(squadId: string, report: string, params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== false) qs.set(k, String(v));
  });
  const q = qs.toString();
  return `/squads/${encodeURIComponent(squadId)}/jira-reports/${report}${q ? `?${q}` : ''}`;
}

/** Relatórios ágeis do Jira da squad. `refresh` pede ao servidor para buscar de novo no Jira. */
export const jiraReportsApi = {
  sprints: (squadId: string, refresh?: boolean) =>
    call<{ sprints: SprintOption[] }>(reportUrl(squadId, 'sprints', { refresh })).then((r) => r.sprints),
  epics: (squadId: string, refresh?: boolean) =>
    call<{ epics: EpicOption[] }>(reportUrl(squadId, 'epics', { refresh })).then((r) => r.epics),
  versions: (squadId: string, refresh?: boolean) =>
    call<{ versions: VersionOption[] }>(reportUrl(squadId, 'versions', { refresh })).then((r) => r.versions),
  sprintProgress: (squadId: string, sprintId: number, refresh?: boolean) =>
    call<SprintProgress>(reportUrl(squadId, 'sprint-progress', { sprintId, refresh })),
  sprintReport: (squadId: string, sprintId: number, refresh?: boolean) =>
    call<SprintReport>(reportUrl(squadId, 'sprint-report', { sprintId, refresh })),
  sprintComparison: (squadId: string, refresh?: boolean) => call<SprintComparison>(reportUrl(squadId, 'sprint-comparison', { refresh })),
  velocity: (squadId: string, refresh?: boolean) => call<Velocity>(reportUrl(squadId, 'velocity', { refresh })),
  cumulativeFlow: (squadId: string, days: number, refresh?: boolean) =>
    call<CumulativeFlow>(reportUrl(squadId, 'cumulative-flow', { days, refresh })),
  controlChart: (squadId: string, days: number, refresh?: boolean) =>
    call<ControlChart>(reportUrl(squadId, 'control-chart', { days, refresh })),
  epic: (squadId: string, epicKey: string, refresh?: boolean) =>
    call<ScopeReport>(reportUrl(squadId, 'epic', { epicKey, refresh })),
  version: (squadId: string, versionId: number, refresh?: boolean) =>
    call<ScopeReport>(reportUrl(squadId, 'version', { versionId, refresh })),
};

/** Preferência de tela da pessoa logada (guardada no servidor). `null` = ainda não escolheu. */
export const uiPreferencesApi = {
  get: (key: string) => call<{ value: unknown }>(`/me/preferences/${encodeURIComponent(key)}`).then((r) => r.value ?? null),
  put: (key: string, value: unknown) =>
    call<{ value: unknown }>(`/me/preferences/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ value }) }).then((r) => r.value),
};
