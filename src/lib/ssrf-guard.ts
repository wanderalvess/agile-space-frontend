import dns from 'dns';

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal']);
const BLOCKED_SUFFIXES = ['.local', '.localhost', '.internal'];
const NOT_ALLOWED = 'Host de destino não permitido.';

function isPrivateOrReservedIpv4(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 127 || a === 10) return true; // "esta rede", loopback, privada
  if (a === 172 && b >= 16 && b <= 31) return true; // privada
  if (a === 192 && b === 168) return true; // privada
  if (a === 169 && b === 254) return true; // link-local (inclui metadata de nuvem: 169.254.169.254)
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT (redes internas de nuvem)
  if (a === 192 && b === 0 && c === 0) return true; // reservada IETF
  if (a === 198 && (b === 18 || b === 19)) return true; // testes de rede
  return a >= 224; // multicast, reservadas e broadcast
}

/** Os 8 grupos de um IPv6 (aceita "::" e o final em IPv4), ou null se não for IPv6. */
function ipv6Groups(ip: string): number[] | null {
  let text = ip.toLowerCase().split('%')[0];
  const dotted = text.match(/^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(2).map(Number);
    text = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string) => (s ? s.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN)) : []);
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  const missing = 8 - head.length - tail.length;
  const groups = halves.length === 2 ? [...head, ...Array(Math.max(missing, 0)).fill(0), ...tail] : head;
  return groups.length === 8 && groups.every((g) => !Number.isNaN(g)) ? groups : null;
}

/** Endereço que o servidor não pode alcançar em nome de alguém. Texto que não é IP conta como proibido. */
export function isPrivateOrReservedIp(ip: string): boolean {
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) return isPrivateOrReservedIpv4(Number(v4[1]), Number(v4[2]), Number(v4[3]));

  const g = ipv6Groups(ip);
  if (!g) return true;
  const embedded = (hi: number, lo: number) => isPrivateOrReservedIpv4(hi >> 8, hi & 0xff, lo >> 8);
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::, ::1 e IPv4 compatível (obsoleto)
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return embedded(g[6], g[7]); // ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return embedded(g[6], g[7]); // NAT64
  if (g[0] === 0x2002) return embedded(g[1], g[2]); // 6to4
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link-local e site-local
  if ((g[0] & 0xfe00) === 0xfc00) return true; // privada fc00::/7
  return (g[0] & 0xff00) === 0xff00; // multicast
}

/**
 * Valida um domínio/URL informado pelo cliente antes de o servidor fazer fetch para ele, bloqueando alvos
 * internos (loopback, redes privadas, metadata de nuvem) para a rota não virar um proxy SSRF. Resolve o DNS e
 * confere todos os IPs.
 *
 * O endereço é lido pelo mesmo interpretador de URL que o fetch usa: cortar o texto à mão deixava passar
 * "127.0.0.1#@site.com", em que o guarda via site.com e o fetch ia para 127.0.0.1.
 *
 * Devolve `host[:porta][/caminho]` normalizado, sem barra no fim. Quem chama monta a URL a partir deste retorno,
 * nunca do texto original.
 */
export async function resolveSafeHost(rawDomainOrUrl: string): Promise<string> {
  if (!rawDomainOrUrl || typeof rawDomainOrUrl !== 'string') {
    throw new Error('Domínio/URL inválido.');
  }
  const cleaned = rawDomainOrUrl.trim().replace(/^https?:\/\//i, '');
  // Nada disto faz parte de um endereço de servidor; são os caracteres que mudam o destino da chamada.
  if (/[\\@?#\s\u0000-\u001f]/.test(cleaned)) throw new Error(NOT_ALLOWED);

  let url: URL;
  try {
    url = new URL(`https://${cleaned}`);
  } catch {
    throw new Error('Domínio/URL inválido.');
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_SUFFIXES.some((s) => hostname.endsWith(s))) {
    throw new Error(NOT_ALLOWED);
  }
  const safe = `${url.host}${url.pathname}`.replace(/\/+$/, '');

  // O URL já normaliza "127.1", "2130706433" e "0x7f.1" para a forma com quatro números.
  const literal = hostname.startsWith('[') ? hostname.slice(1, -1) : /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ? hostname : null;
  if (literal) {
    if (isPrivateOrReservedIp(literal)) throw new Error(NOT_ALLOWED);
    return safe;
  }

  let records: { address: string }[];
  try {
    records = await dns.promises.lookup(hostname, { all: true });
  } catch {
    throw new Error('Não foi possível resolver o host informado.');
  }
  if (records.length === 0) throw new Error('Não foi possível resolver o host informado.');
  if (records.some((rec) => isPrivateOrReservedIp(rec.address))) throw new Error(NOT_ALLOWED);
  return safe;
}
