/**
 * "Entrar com o código ou link" das entradas dos rituais: um campo só, que aceita o link de qualquer ritual.
 * O link diz de qual sala se trata; o código puro vale para o ritual em que a pessoa está. Regras puras, sem tela.
 */

export type RitualKind = 'poker' | 'retro' | 'showcase' | 'brainstorming' | 'health' | 'action-plan';

const PATH_OF: Record<RitualKind, string> = {
  poker: 'room',
  retro: 'retro',
  showcase: 'showcase',
  brainstorming: 'brainstorming',
  health: 'health-check',
  'action-plan': 'action-plan',
};
const KIND_OF = new Map(Object.entries(PATH_OF).map(([kind, path]) => [path, kind as RitualKind]));

export type RitualJoinReading =
  | { state: 'empty' }
  | { state: 'invalid' }
  /** `kind` ausente = pesquisa livre (não é sala de ritual, mas o link abre). */
  | { state: 'ok'; id: string; href: string; kind?: RitualKind; fromLink: boolean };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const UUID_IN_TEXT = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;
/** O endereço pode vir no meio de um convite colado inteiro ("Entre na sala: https://…"). */
const ROOM_LINK = /(?:^|[\s/])(room|retro|showcase|brainstorming|health-check|action-plan|pesquisas?)\/([^?#\s]+)/i;

function cleanId(raw: string): string | null {
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    /* fica o trecho cru */
  }
  id = id.trim().replace(/[.,;:)\]"']+$/, '');
  return SAFE_ID.test(id) ? id : null;
}

/**
 * O UUID é gravado em minúsculas e o servidor diferencia. Fora dele, o código curto do Poker e da Retro é em
 * maiúsculas; nos outros rituais as letras ficam como vieram.
 */
function normalizeId(id: string, kind: RitualKind): string {
  if (UUID.test(id)) return id.toLowerCase();
  return kind === 'poker' || kind === 'retro' ? id.toUpperCase() : id;
}

export function ritualRoomHref(kind: RitualKind, id: string): string {
  return `/${PATH_OF[kind]}/${encodeURIComponent(id)}`;
}

const room = (kind: RitualKind, raw: string, fromLink: boolean): RitualJoinReading => {
  const clean = cleanId(raw);
  if (!clean) return { state: 'invalid' };
  const id = normalizeId(clean, kind);
  return { state: 'ok', kind, id, href: ritualRoomHref(kind, id), fromLink };
};

/** Lê o que a pessoa digitou ou colou, estando na entrada do ritual `current`. */
export function readRitualJoin(raw: string, current: RitualKind): RitualJoinReading {
  const text = (raw ?? '').trim();
  if (!text) return { state: 'empty' };

  const link = ROOM_LINK.exec(text);
  if (link) {
    const path = link[1].toLowerCase();
    const segments = link[2].split('/').filter(Boolean);
    const isFreeSurvey = path.startsWith('pesquisa') || (path === 'health-check' && segments[0]?.toLowerCase() === 'livre');
    if (isFreeSurvey) {
      const clean = cleanId(segments[path === 'health-check' ? 1 : 0] ?? '');
      if (!clean || clean.toLowerCase() === 'nova') return { state: 'invalid' };
      const id = UUID.test(clean) ? clean.toLowerCase() : clean;
      // `/pesquisa/ID` é a página de responder; as outras duas são o relatório de quem criou.
      return { state: 'ok', id, href: `${path === 'pesquisa' ? '/pesquisa' : '/health-check/livre'}/${encodeURIComponent(id)}`, fromLink: true };
    }
    return room(KIND_OF.get(path)!, segments[0] ?? '', true);
  }

  if (/[/\s]/.test(text)) {
    // Texto solto ou endereço desconhecido: só serve se trouxer um ID completo.
    const uuid = UUID_IN_TEXT.exec(text);
    return uuid ? room(current, uuid[0], true) : { state: 'invalid' };
  }
  return room(current, text, false);
}
