// Conversão de HTML (formato de armazenamento do `content` de um KnowledgeDocument)
// para markdown/texto puro, usada tanto pelo botão "Baixar" da UI (src/app/knowledge/kb/page.tsx)
// quanto pelas rotas da API pública (src/app/api/v1/knowledge/docs/**). Sem DOM: roda igual no
// navegador e no servidor.

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  mdash: '—', ndash: '–', hellip: '…', copy: '©', reg: '®', trade: '™',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
};
const ACCENTS: Record<string, string> = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' };

/** Código inválido (&#99999999;) fica como veio, em vez de derrubar o download. */
function codePoint(code: number, original: string): string {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : original;
}

function decodeHtmlEntities(source: string): string {
  const str = source.replaceAll('\0', '');
  // Uma passada só: "&amp;lt;" é o texto "&lt;", não o sinal "<".
  return str.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (match, dec, hex, name) => {
    if (dec) return codePoint(parseInt(dec, 10), match);
    if (hex) return codePoint(parseInt(hex, 16), match);
    const named = NAMED_ENTITIES[name] ?? NAMED_ENTITIES[name.toLowerCase()];
    if (named) return named;
    const accent = /^([A-Za-z])(acute|grave|circ|tilde|uml|cedil)$/.exec(name);
    return accent ? (accent[1] + ACCENTS[accent[2]]).normalize('NFC') : match;
  });
}

const TOKEN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^\s/>]*(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;
const VOID = new Set(['br', 'hr', 'img', 'input', 'col', 'wbr', 'meta', 'link', 'source']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'address', 'details', 'summary']);
const HIDDEN = new Set(['script', 'style', 'template', 'noscript']);

interface Node { tag: string; attrs: string; children: (Node | string)[] }

function parse(html: string): Node {
  const root: Node = { tag: '', attrs: '', children: [] };
  const stack = [root];
  for (const token of html.match(TOKEN) ?? []) {
    const top = stack[stack.length - 1];
    if (token.startsWith('<!--')) continue;
    const m = /^<(\/?)([a-zA-Z][^\s/>]*)([\s\S]*?)\/?>$/.exec(token);
    if (!m) { top.children.push(decodeHtmlEntities(token)); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      // Fechamento: desce até a tag correspondente; sem par, é ignorado.
      const at = stack.map((n) => n.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    if (tag === 'li' && top.tag === 'li') stack.pop(); // <li> sem fechar
    const node: Node = { tag, attrs: m[3], children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID.has(tag)) stack.push(node);
  }
  return root;
}

function attr(node: Node, name: string): string {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(node.attrs);
  return m ? decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? '') : '';
}

/** Texto cru do nó, com os espaços originais (para código). */
function rawText(node: Node | string): string {
  if (typeof node === 'string') return node;
  if (node.tag === 'br') return '\n';
  return node.children.map(rawText).join('');
}

const find = (node: Node, tags: string[], stop: string[] = []): Node[] =>
  node.children.flatMap((c) => (typeof c === 'string' ? [] : tags.includes(c.tag) ? [c] : stop.includes(c.tag) ? [] : find(c, tags, stop)));

/** Quebra de linha dentro de código: marcada para a limpeza final não juntar linhas em branco nem tirar o recuo. */
const CODE_BREAK = '\u0000';
const squeeze = (s: string) => s.replace(/\n{3,}/g, '\n\n').trim();
/** Marca em volta do texto sem engolir os espaços das pontas: "<b> x </b>" vira " **x** ". */
function wrap(text: string, mark: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : text;
}

function render(node: Node | string, md: boolean): string {
  if (typeof node === 'string') return node.replace(/[ \t\r\n]+/g, ' ');
  if (HIDDEN.has(node.tag)) return '';
  const inner = () => node.children.map((c) => render(c, md)).join('');
  const block = (text: string) => `\n\n${squeeze(text)}\n\n`;

  const heading = /^h([1-6])$/.exec(node.tag);
  if (heading) {
    const text = inner().replace(/\s+/g, ' ').trim();
    return text ? `\n\n${md ? '#'.repeat(+heading[1]) + ' ' : ''}${text}\n\n` : '';
  }
  switch (node.tag) {
    case 'br': return '\n';
    case 'hr': return md ? '\n\n---\n\n' : '\n\n';
    case 'strong': case 'b': return md ? wrap(inner(), '**') : inner();
    case 'em': case 'i': return md ? wrap(inner(), '*') : inner();
    case 's': case 'del': return md ? wrap(inner(), '~~') : inner();
    case 'code': {
      const text = rawText(node);
      return md && text ? (text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``) : text;
    }
    case 'pre': {
      const text = rawText(node).replace(/^\n|\s+$/g, '');
      const kept = text.replace(/\n/g, CODE_BREAK);
      if (!md) return `\n\n${kept}\n\n`;
      const code = find(node, ['code'])[0];
      const language = /(?:language|lang)-([\w+#-]+)/.exec(attr(code ?? node, 'class'))?.[1] ?? '';
      const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((t) => t.length + 1)));
      return `\n\n${fence}${language}${CODE_BREAK}${kept}${CODE_BREAK}${fence}\n\n`;
    }
    case 'a': {
      const href = attr(node, 'href').trim();
      const text = inner();
      if (!md || !href || href.startsWith('#') || /^\s*(javascript|data|vbscript):/i.test(href)) return text;
      return `[${text.trim() || href}](${href.replace(/[ ()]/g, (c) => encodeURIComponent(c).replace('(', '%28').replace(')', '%29'))})`;
    }
    case 'img': {
      const alt = attr(node, 'alt');
      const src = attr(node, 'src');
      // Imagem embutida (data:) viraria milhares de caracteres no meio do texto.
      return md && /^(https?:)?\//i.test(src) ? `![${alt}](${src})` : alt;
    }
    case 'ul': case 'ol': {
      const items = node.children.filter((c): c is Node => typeof c !== 'string' && c.tag === 'li');
      const start = Number(attr(node, 'start')) || 1;
      const lines = items.map((li, i) => {
        const marker = node.tag === 'ol' ? `${start + i}. ` : md ? '- ' : '• ';
        const text = squeeze(li.children.map((c) => render(c, md)).join('')).replace(/\n\n(?= *(?:[-•]|\d+\.) )/g, '\n');
        return marker + text.replace(/([\n\0])(?!\n|$)/g, `$1${' '.repeat(marker.length)}`);
      });
      return `\n\n${lines.join('\n')}\n\n`;
    }
    case 'blockquote': return md ? `\n\n${squeeze(inner()).replace(/^/gm, '> ')}\n\n` : block(inner());
    case 'table': {
      const rows = find(node, ['tr'], ['table']).map((tr) =>
        find(tr, ['td', 'th'], ['table']).map((c) => squeeze(c.children.map((x) => render(x, md)).join('')).replace(/\s*\n\s*/g, ' ')));
      const width = Math.max(0, ...rows.map((r) => r.length));
      if (!width) return '';
      if (!md) return `\n\n${rows.map((r) => r.join(' | ')).join('\n')}\n\n`;
      const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => (r[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
      return `\n\n${[line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')}\n\n`;
    }
    default: return BLOCK.has(node.tag) ? block(inner()) : inner();
  }
}

/** Espaços sobrando no começo e no fim das linhas somem, menos dentro de bloco de código e de lista recuada. */
function tidy(text: string): string {
  return squeeze(text.replace(/[ \t]+\n/g, '\n').replace(/\n (?=\S)/g, '\n')).replaceAll(CODE_BREAK, '\n');
}

export function htmlToMarkdown(html: string): string {
  return html ? tidy(render(parse(html), true)) : '';
}

export function htmlToPlainText(html: string): string {
  return html ? tidy(render(parse(html), false)) : '';
}

export type KnowledgeExportFormat = 'html' | 'md' | 'txt';

export function exportKnowledgeContent(html: string, format: KnowledgeExportFormat): { body: string; contentType: string; extension: string } {
  switch (format) {
    case 'md':
      return { body: htmlToMarkdown(html), contentType: 'text/markdown; charset=utf-8', extension: 'md' };
    case 'txt':
      return { body: htmlToPlainText(html), contentType: 'text/plain; charset=utf-8', extension: 'txt' };
    case 'html':
    default:
      return { body: html || '', contentType: 'text/html; charset=utf-8', extension: 'html' };
  }
}
