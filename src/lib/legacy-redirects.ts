import { SQUAD_REDIRECTS } from './squad-areas';

/**
 * Rotas que deixaram de existir e para onde vão (redirect permanente, 308, no next.config).
 * Links salvos, e-mails e a barra de endereços continuam funcionando.
 */
export interface LegacyRedirect {
  source: string;
  destination: string;
  permanent: true;
  has?: Array<{ type: 'query'; key: string; value?: string }>;
}

export const LEGACY_REDIRECTS: LegacyRedirect[] = [
  // /painel virou o Resumo da squad.
  { source: '/painel', destination: '/squad', permanent: true },
  // /dashboards/* (atalhos antigos do painel do PO) caem nos painéis por papel, dentro das Métricas.
  { source: '/dashboards/:path*', destination: '/squad/metricas?pergunta=papel', permanent: true },
  // /projects só repassava para a administração.
  { source: '/projects', destination: '/admin?tab=jira', permanent: true },
  // Telas soltas da squad viraram abas e seções de /squad (ver squad-areas.ts).
  ...SQUAD_REDIRECTS,
];
