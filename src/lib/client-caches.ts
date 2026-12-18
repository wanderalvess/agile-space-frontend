import { clearJiraReportCache } from '@/hooks/useJiraReport';
import { clearSquadDashboardCache } from '@/hooks/squad-dashboard-cache';
import { invalidateReads } from '@/lib/read-cache';

/**
 * Esquece tudo o que o navegador guardou de leituras (cache curto da squad, relatórios, Resumo). Chamado quando a
 * pessoa sai ou quando entra outra conta na mesma aba: sem isso, a conta nova via por alguns segundos (ou, no caso de
 * um relatório que ela não pode ler, sem prazo) o que a anterior tinha carregado.
 */
export function clearClientCaches(): void {
  invalidateReads();
  clearJiraReportCache();
  clearSquadDashboardCache();
}
