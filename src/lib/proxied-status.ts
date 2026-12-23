/**
 * As rotas do portal que falam com outro sistema (TDN, Jira) não podem repassar o 401 dele: para o navegador, 401 numa
 * rota do portal quer dizer "a sessão do portal acabou", e a pessoa era deslogada só porque o token do TDN venceu.
 */

/** Status a devolver ao navegador para uma falha do sistema de fora. */
export function proxiedStatus(upstream: number): number {
  return upstream === 401 ? 422 : upstream;
}

/** Frase para credencial recusada pelo sistema de fora; null quando a falha é outra. */
export function upstreamAuthMessage(upstream: number, system: 'TDN' | 'Jira'): string | null {
  return upstream === 401 ? `O ${system} recusou o seu token. Confira se ele venceu e atualize nas suas conexões.` : null;
}
