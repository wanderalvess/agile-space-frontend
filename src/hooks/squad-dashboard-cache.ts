import type { SquadIssueSnapshot, SquadMember, SquadMetricsRollup } from '@/lib/types';

/**
 * Último placar, issues e time de cada squad, guardados no navegador: voltar ao Resumo (ou trocar de aba, que monta
 * a leitura de novo) mostra a tela já preenchida e atualiza por trás, sem o esqueleto. Fica num módulo leve para os
 * testes poderem limpar sem carregar o hook.
 */
export const lastBySquad = new Map<string, { rollup: SquadMetricsRollup | null; issues: SquadIssueSnapshot[]; members: SquadMember[] }>();

/** Só para testes: esquece o que foi guardado. */
export function clearSquadDashboardCache(): void {
  lastBySquad.clear();
}
