/**
 * Reescreve um JSON sem passar os números pelo JavaScript.
 *
 * `JSON.stringify(JSON.parse(texto))` altera o conteúdo em silêncio: 12345678901234567890 vira
 * 12345678901234567000, 1.50 vira 1.5 e chaves repetidas somem. Aqui só os espaços mudam: textos e números saem
 * como entraram. O texto precisa ser um JSON válido (quem chama confere antes com JSON.parse).
 */

const TOKEN = /"(?:[^"\\]|\\[\s\S])*"|[{}[\]:,]|[^\s{}[\]:,"]+/g;

/** Com `indent` ("  ", "\t" ou número de espaços) formata; sem `indent` deixa numa linha só. */
export function reindentJson(text: string, indent?: number | string): string {
  const unit = typeof indent === 'number' ? ' '.repeat(indent) : indent ?? '';
  const pretty = unit.length > 0;
  const tokens = text.match(TOKEN) ?? [];
  const out: string[] = [];
  let level = 0;
  const breakLine = () => out.push('\n', unit.repeat(level));

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '{' || t === '[') {
      out.push(t);
      if (tokens[i + 1] === '}' || tokens[i + 1] === ']') continue;
      level++;
      if (pretty) breakLine();
    } else if (t === '}' || t === ']') {
      const empty = tokens[i - 1] === '{' || tokens[i - 1] === '[';
      if (!empty) {
        level--;
        if (pretty) breakLine();
      }
      out.push(t);
    } else if (t === ',') {
      out.push(t);
      if (pretty) breakLine();
    } else if (t === ':') {
      out.push(pretty ? ': ' : ':');
    } else {
      out.push(t);
    }
  }
  return out.join('');
}

/** Texto cru do valor de `key` no objeto raiz, ou null se não houver. Se a chave se repete, vale a última (como no JSON.parse). */
export function rawProperty(text: string, key: string): string | null {
  const re = new RegExp(TOKEN.source, 'g');
  let level = 0;
  let found: string | null = null;
  let start = -1; // início do valor que estamos medindo
  let lastEnd = 0;
  let expectKey = false;
  let current: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const t = m[0];
    const closing = t === '}' || t === ']';
    if (level === 1 && start >= 0 && (t === ',' || closing)) {
      if (current === key) found = text.slice(start, lastEnd);
      start = -1;
    }
    if (t === '{' || t === '[') {
      if (level === 1 && start === -2) start = m.index;
      if (level === 0) {
        if (t === '[') return null;
        expectKey = true;
      }
      level++;
    } else if (closing) {
      level--;
    } else if (level === 1 && t === ',') {
      expectKey = true;
    } else if (level === 1 && t === ':' && start === -1) {
      start = -2; // o próximo token é o valor
    } else if (level === 1 && expectKey) {
      current = JSON.parse(t) as string;
      expectKey = false;
    } else if (level === 1 && start === -2) {
      start = m.index;
    }
    lastEnd = m.index + t.length;
  }
  return found;
}
