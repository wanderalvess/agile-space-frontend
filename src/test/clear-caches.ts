import { afterEach } from 'vitest';
import { clearJiraReportCache } from '@/hooks/useJiraReport';
import { clearSquadDashboardCache } from '@/hooks/squad-dashboard-cache';
import { invalidateReads } from '@/lib/read-cache';

// Os caches de leitura vivem no módulo: sem isto, um teste veria a resposta guardada pelo anterior.
afterEach(() => {
  clearJiraReportCache();
  clearSquadDashboardCache();
  invalidateReads();
});
