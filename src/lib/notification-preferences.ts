/** Contrato da central "Meu espaço › Notificações" (catálogo e escolhas vêm do servidor). */

export type NotificationGroup = 'SALAS' | 'PORTAL' | 'CONTA' | 'SQUAD';

export interface NotificationPreferenceItem {
  tipo: string;
  grupo: NotificationGroup | string;
  titulo: string;
  descricao: string;
  /** Sempre ligado: a pessoa não pode desligar. */
  essencial: boolean;
  ativo: boolean;
  /** Caminho da tela que escolhe este aviso (quando não é a central). */
  gerenciadoEm: string | null;
  /** Vai também aos aparelhos em que a pessoa ligou os avisos. Ausente em servidor antigo. */
  noAparelho?: boolean;
}

/** "Meu Google Chat": o que a tela pode saber do webhook pessoal (a URL nunca volta do servidor). */
export interface MyChatStatus {
  configured: boolean;
  spaceHint: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

export const GROUP_LABELS: Record<string, string> = {
  SALAS: 'Salas e planos de ação',
  PORTAL: 'Portal',
  // Não é só liderança: discrepâncias valem para cada pessoa (os próprios itens). O que é só da liderança diz isso no item.
  SQUAD: 'Por squad',
  CONTA: 'Conta e acesso',
};

export const GROUP_ORDER = ['SALAS', 'PORTAL', 'SQUAD', 'CONTA'] as const;

/** Agrupa mantendo a ordem do catálogo; grupo desconhecido vai para o fim. */
export function groupItems(items: readonly NotificationPreferenceItem[]): { grupo: string; label: string; items: NotificationPreferenceItem[] }[] {
  const order = [...GROUP_ORDER, ...items.map((i) => i.grupo).filter((g) => !(GROUP_ORDER as readonly string[]).includes(g))];
  return Array.from(new Set(order))
    .map((g) => ({ grupo: g, label: GROUP_LABELS[g] ?? g, items: items.filter((i) => i.grupo === g) }))
    .filter((g) => g.items.length > 0);
}

/** "3 de 4 ligados" para o resumo; só conta o que a pessoa pode escolher aqui. */
export function summarizeChoices(items: readonly NotificationPreferenceItem[]): string {
  const own = items.filter((i) => !i.essencial && !i.gerenciadoEm);
  if (own.length === 0) return '';
  const on = own.filter((i) => i.ativo).length;
  return on === own.length ? 'Tudo ligado' : on === 0 ? 'Tudo desligado' : `${on} de ${own.length} ligados`;
}
