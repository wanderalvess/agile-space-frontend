'use client';

import { jiraReportsApi } from '@/app/squad/jira-reports-api';
import { useJiraReport } from '@/hooks/useJiraReport';

/** Sprints, épicos e versões do quadro da squad, para os seletores e para as escolhas padrão. */
export function useReportChoices(squadId: string, need: { epics: boolean; versions: boolean }) {
  const sprints = useJiraReport(squadId ? `${squadId}|sprints` : null, (r) => jiraReportsApi.sprints(squadId, r));
  const epics = useJiraReport(squadId && need.epics ? `${squadId}|epics` : null, (r) => jiraReportsApi.epics(squadId, r));
  const versions = useJiraReport(squadId && need.versions ? `${squadId}|versions` : null, (r) => jiraReportsApi.versions(squadId, r));
  return { sprints, epics, versions };
}
