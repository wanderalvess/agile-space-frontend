import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import * as yaml from 'js-yaml';
import { reindentJson } from '../json-raw';

/**
 * Formatar e converter JSON, XML e YAML (Estúdio de Dados).
 * Regra da casa: formatar só mexe em espaços, e converter não altera valores (número grande, zeros à esquerda).
 * Todas as funções devolvem `{ output, error }` e nunca lançam: o erro é uma frase em PT-BR
 * que, quando há posição, traz "linha N, coluna M".
 */

export type DataFormat = 'json' | 'xml' | 'yaml' | 'sql';
export type ConvertFormat = 'json' | 'xml' | 'yaml';
export interface Processed {
  output: string;
  error: string | null;
  /** Aviso sobre algo que o resultado não traz (ex.: comentários do YAML). */
  note?: string;
}

export const FORMAT_LABEL: Record<DataFormat, string> = { json: 'JSON', xml: 'XML', yaml: 'YAML', sql: 'SQL' };

export const SAMPLE_JSON = '{"projeto":"DDWMISSI","status":"em andamento","pontos":8,"tags":["api","qa"],"dono":{"nome":"Ana","ativo":true}}';
export const SAMPLE_XML = '<?xml version="1.0" encoding="UTF-8"?><projeto id="1"><nome>DDWMISSI</nome><itens><item>A</item><item>B</item></itens><vazio/></projeto>';
export const SAMPLE_YAML = 'projeto: DDWMISSI\nstatus: em andamento\npontos: 8\ntags:\n  - api\n  - qa\ndono:\n  nome: Ana\n  ativo: true\n';

/** Posição "linha N, coluna M" dentro de uma mensagem de erro, se houver. */
export function parseErrorPosition(message: string | null | undefined): { line: number; col: number } | null {
  if (!message) return null;
  const m = message.match(/linha (\d+), coluna (\d+)/i);
  return m ? { line: parseInt(m[1], 10), col: parseInt(m[2], 10) } : null;
}

// Converte posição absoluta em linha/coluna (1-based).
export function lineColumn(text: string, position: number) {
  const lines = text.slice(0, position).split('\n');
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

// Mensagens do JSON.parse variam entre engines: "at position N" (V8 antigo),
// "(line L column C)" (V8 novo) ou "line L column C" (Firefox). Extraímos o que der.
export function describeJsonError(text: string, message: string): string {
  const lc = message.match(/line (\d+) column (\d+)/i);
  if (lc) return `JSON inválido na linha ${lc[1]}, coluna ${lc[2]}.`;
  const pos = message.match(/position (\d+)/i);
  if (pos) {
    const { line, column } = lineColumn(text, parseInt(pos[1], 10));
    return `JSON inválido na linha ${line}, coluna ${column}.`;
  }
  return `JSON inválido: ${message}`;
}

export function processJson(text: string, mode: 'format' | 'minify', indent: number | string): Processed {
  if (!text.trim()) return { output: '', error: null };
  try {
    JSON.parse(text); // só para conferir: o texto é reescrito sem passar os números pelo JavaScript
    return { output: reindentJson(text, mode === 'format' ? indent : undefined), error: null };
  } catch (e) {
    return { output: '', error: describeJsonError(text, e instanceof Error ? e.message : String(e)) };
  }
}

// ---- XML ------------------------------------------------------------------
// Valores sempre como texto ao ler: quem decide o que vira número é `typedXmlValue`.
const XML_OPTS = { ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false, parseAttributeValue: false };

const XML_TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[\s\S]*?\])*>|<(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/gi;

type XmlNode = { raw: string; close?: string; children?: XmlNode[] };

/** Árvore só com o texto original de cada pedaço: nada é decodificado nem reescrito. */
function xmlTree(xml: string): XmlNode[] {
  const root: XmlNode = { raw: '', children: [] };
  const stack = [root];
  for (const raw of xml.match(XML_TOKEN) ?? []) {
    const top = stack[stack.length - 1];
    if (raw.startsWith('</')) {
      if (stack.length > 1) stack.pop()!.close = raw;
    } else if (/^<[^!?]/.test(raw) && !raw.endsWith('/>')) {
      const node: XmlNode = { raw, close: '', children: [] };
      top.children!.push(node);
      stack.push(node);
    } else {
      top.children!.push({ raw });
    }
  }
  return root.children!;
}

const isBlank = (n: XmlNode) => !n.children && !n.raw.trim();
/** Texto ou CDATA: dentro de um elemento assim o espaço faz parte do valor. */
const isText = (n: XmlNode) => !n.children && !isBlank(n) && (!n.raw.startsWith('<') || /^<!\[CDATA\[/i.test(n.raw));
const verbatim = (n: XmlNode): string => n.raw + (n.children?.map(verbatim).join('') ?? '') + (n.close ?? '');

function renderXml(nodes: XmlNode[], tab: string, newline: string, level = 0): string {
  return nodes
    .filter((n) => !isBlank(n))
    .map((n) => {
      const pad = tab.repeat(level);
      // Sem filhos elementos (ou com texto no meio): sai como veio, para não acrescentar espaço ao valor.
      if (!n.children || n.children.every(isBlank) || n.children.some(isText)) return pad + verbatim(n).trim();
      return pad + n.raw + newline + renderXml(n.children, tab, newline, level + 1) + newline + pad + n.close;
    })
    .join(newline);
}

/** Recuo de 2 espaços, um elemento por linha. A validação com linha e coluna acontece antes, em processXml. */
export function formatXml(xml: string): string {
  return renderXml(xmlTree(xml), '  ', '\n');
}

export function processXml(text: string, mode: 'format' | 'minify'): Processed {
  if (!text.trim()) return { output: '', error: null };
  try {
    const valid = XMLValidator.validate(text);
    if (valid !== true) {
      return { output: '', error: `XML inválido na linha ${valid.err.line}, coluna ${valid.err.col}: ${valid.err.msg}` };
    }
    if (mode === 'minify') return { output: renderXml(xmlTree(text), '', ''), error: null };
    return { output: formatXml(text), error: null };
  } catch (e) {
    return { output: '', error: `Falha ao processar: ${e instanceof Error ? e.message : String(e)}` };
  }
}

// ---- YAML -----------------------------------------------------------------
function yamlError(e: unknown, label: string): string {
  const msg = e instanceof Error ? e.message : String(e);
  const mark = (e as { mark?: { line: number; column: number } }).mark;
  const where = mark ? ` na linha ${mark.line + 1}, coluna ${mark.column + 1}` : '';
  return `${label} inválido${where}: ${msg.split('\n')[0]}`;
}

// Marca o número que o JavaScript mudaria (12345678901234567890, 0123, 1.50): ele viaja como texto entre dois
// caracteres de uso privado e volta ao que era depois de escrever o resultado.
const RAW_OPEN = '\uE000';
const RAW_CLOSE = '\uE001';
const rawNumber = (source: string) => RAW_OPEN + source + RAW_CLOSE;
const RAW_NUMBER = /\uE000([^\uE001]*)\uE001/g;
const restoreNumbers = (text: string) => text.replace(RAW_NUMBER, '$1');

function keepSource(tag: typeof yaml.intCoreTag, name: string) {
  return yaml.defineScalarTag<unknown>(name, {
    implicit: true,
    implicitFirstChars: tag.implicitFirstChars,
    resolve: (source, isExplicit, tagName) => {
      const value = tag.resolve(source, isExplicit, tagName);
      if (value === yaml.NOT_RESOLVED) return value;
      return String(value) === source ? value : rawNumber(source);
    },
    identify: () => false,
  });
}
const YAML_READ = yaml.CORE_SCHEMA.withTags(
  keepSource(yaml.intCoreTag, 'tag:yaml.org,2002:int'),
  keepSource(yaml.floatCoreTag, 'tag:yaml.org,2002:float'),
);
/** Para converter: além dos números, aplica as chaves de mesclagem (`<<: *base`). */
const YAML_READ_MERGED = YAML_READ.withTags(yaml.mergeTag);

/** Formata YAML relendo e reescrevendo com o recuo pedido. Vários documentos (---) continuam separados. */
export function processYaml(text: string, indent = 2): Processed {
  if (!text.trim()) return { output: '', error: null };
  try {
    const docs = yaml.loadAll(text, { schema: YAML_READ });
    const output = docs.map((doc) => restoreNumbers(yaml.dump(doc, { indent, lineWidth: -1 }))).join('---\n');
    const hasComments = /(^|\s)#/m.test(text.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, ''));
    return hasComments ? { output, error: null, note: 'Os comentários (#) não são mantidos.' } : { output, error: null };
  } catch (e) {
    return { output: '', error: yamlError(e, 'YAML') };
  }
}

// ---- Conversão ------------------------------------------------------------
type Reviver = (key: string, value: unknown, context?: { source?: string }) => unknown;

/** Número que muda ao passar pelo JavaScript fica marcado com o texto original (navegador sem suporte: como antes). */
const keepNumbers: Reviver = (_key, value, context) =>
  typeof value === 'number' && context?.source !== undefined && String(value) !== context.source ? rawNumber(context.source) : value;

/**
 * Texto de um elemento XML: vira número ou booleano só quando a volta dá exatamente o mesmo texto. CNPJ, CEP, chave de
 * nota e código com zero à esquerda continuam texto. Atributos (@_) são sempre texto.
 */
function typedXmlValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(typedXmlValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, k.startsWith('@_') || k.startsWith('?') ? v : typedXmlValue(v)]),
    );
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (typeof value === 'string' && value !== '' && Number.isFinite(Number(value)) && String(Number(value)) === value) return Number(value);
  return value;
}

function parseAs(text: string, from: ConvertFormat): unknown {
  if (from === 'json') return JSON.parse(text, keepNumbers as Parameters<typeof JSON.parse>[1]);
  if (from === 'yaml') {
    const docs = yaml.loadAll(text, { schema: YAML_READ_MERGED });
    if (docs.length > 1) throw new Error('há mais de um documento (---). Converta um de cada vez.');
    return docs[0];
  }
  const valid = XMLValidator.validate(text);
  if (valid !== true) throw Object.assign(new Error(valid.err.msg), { xmlPos: valid.err });
  return typedXmlValue(new XMLParser(XML_OPTS).parse(text));
}

/** O JSON só aceita uma forma de número: 0123 (código) vira texto; as outras formas do YAML (0x1F, +5) viram o valor. */
function jsonNumber(source: string): string {
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(source)) return source;
  if (/^0\d+$/.test(source)) return JSON.stringify(source);
  const n = Number(source.replace(/^\+/, ''));
  return Number.isFinite(n) ? String(n) : JSON.stringify(source);
}

/** O XML tem um elemento raiz só. Lista, valor solto ou objeto com vários campos ganham <raiz>. */
function withSingleRoot(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value).filter((k) => !k.startsWith('?'));
    if (keys.length === 1 && !keys[0].startsWith('@_') && !Array.isArray((value as Record<string, unknown>)[keys[0]])) return value;
    return { raiz: value };
  }
  return { raiz: Array.isArray(value) ? { item: value } : value };
}

function serializeAs(value: unknown, to: ConvertFormat): string {
  if (to === 'json') {
    return JSON.stringify(value, null, 2)
      .replace(/"\uE000([^\uE001]*)\uE001"(?!:)/g, (_m, source: string) => jsonNumber(source))
      .replace(RAW_NUMBER, '$1');
  }
  if (to === 'yaml') return restoreNumbers(yaml.dump(value, { indent: 2, lineWidth: -1 }));
  const xml = restoreNumbers(
    String(new XMLBuilder({ ...XML_OPTS, format: true, indentBy: '  ', suppressBooleanAttributes: false }).build(withSingleRoot(value))).trim(),
  );
  if (XMLValidator.validate(xml) !== true) {
    throw new Error('há nome de campo que o XML não aceita (com espaço, símbolo ou começando por número).');
  }
  return xml;
}

/**
 * Converte entre JSON, XML e YAML passando por um objeto, sem alterar números.
 */
export function convertData(text: string, from: ConvertFormat, to: ConvertFormat): Processed {
  if (!text.trim()) return { output: '', error: null };
  if (from === to) return { output: text, error: null };
  let value: unknown;
  try {
    value = parseAs(text, from);
  } catch (e) {
    if (from === 'json') return { output: '', error: describeJsonError(text, e instanceof Error ? e.message : String(e)) };
    if (from === 'xml') {
      const pos = (e as { xmlPos?: { line: number; col: number; msg: string } }).xmlPos;
      return { output: '', error: pos ? `XML inválido na linha ${pos.line}, coluna ${pos.col}: ${pos.msg}` : `Falha ao processar: ${e instanceof Error ? e.message : String(e)}` };
    }
    return { output: '', error: yamlError(e, 'YAML') };
  }
  try {
    return { output: serializeAs(value, to), error: null };
  } catch (e) {
    return { output: '', error: `Falha ao processar: ${e instanceof Error ? e.message : String(e)}` };
  }
}
