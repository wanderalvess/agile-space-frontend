/**
 * Links para telas da área Squad levam a squad (`?squadId=`), para abrir na squad certa e não na ativa da sessão
 * (ver `useSquadFromLink`). Vale para os links montados no portal e para os dos avisos do sino, inclusive os antigos,
 * gravados sem a squad.
 */
const SQUAD_ROUTES = ['/squad', '/acompanhamento'];

function isSquadRoute(path: string): boolean {
  return SQUAD_ROUTES.some((r) => path === r || path.startsWith(`${r}/`) || path.startsWith(`${r}?`));
}

/** O link com `?squadId=` quando aponta para uma tela da squad e ainda não traz uma squad. Outros links ficam como estão. */
export function linkWithSquad(href: string, squadId: string | null | undefined): string {
  const id = (squadId ?? '').trim();
  if (!id || !href.startsWith('/') || href.startsWith('//')) return href;
  const hashAt = href.indexOf('#');
  const base = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const hash = hashAt >= 0 ? href.slice(hashAt) : '';
  const [path, query = ''] = base.split('?');
  if (!isSquadRoute(path)) return href;
  const params = new URLSearchParams(query);
  if (params.get('squadId')) return href;
  params.set('squadId', id);
  return `${path}?${params.toString()}${hash}`;
}

/** Atalho para as telas de configuração de avisos da squad. */
export function squadAvisosHref(squadId: string): string {
  return linkWithSquad('/squad/configuracoes/avisos', squadId);
}

/** Âncora do bloco "Minhas squads" em Meu espaço › Notificações. */
export const MINHAS_SQUADS_ANCHOR = 'minhas-squads';

/** Meu espaço › Notificações, já no bloco Minhas squads. */
export const MINHAS_SQUADS_HREF = `/workspace?aba=conta&sub=notificacoes#${MINHAS_SQUADS_ANCHOR}`;

/** "squad X" para usar no meio da frase, sem repetir quando o nome já começa com "Squad" ("Squad ALFA"). */
export function squadPhrase(name: string): string {
  const n = name.trim();
  return /^squad\s/i.test(n) ? n : `squad ${n}`;
}
