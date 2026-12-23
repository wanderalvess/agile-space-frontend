// Tipos a partir de um JSON de exemplo: TypeScript, Java e Delphi. Funções puras.
// 1) `infer` descobre a forma, juntando todos os itens de cada lista (campo que falta em algum item é opcional);
// 2) `nameTypes` dá nome a cada objeto (duas estruturas diferentes com o mesmo nome viram Item e Item2);
// 3) cada linguagem escreve a sua saída.

interface Field { type: Shape; optional: boolean }
type Shape = (
  | { kind: 'any' | 'string' | 'boolean' | 'int' | 'long' | 'double' }
  | { kind: 'array'; item: Shape }
  | { kind: 'object'; fields: Map<string, Field> }
) & { nullable?: boolean };

/** Número com o texto original: 1.0 é decimal, e um id de 12 dígitos não cabe em Integer. */
class NumberLiteral {
  constructor(readonly kind: 'int' | 'long' | 'double') {}
}
const INT_MAX = 2_147_483_647;
function numberKind(value: number, source: string): 'int' | 'long' | 'double' {
  if (/[.eE]/.test(source) || !Number.isInteger(value)) return 'double';
  return value > INT_MAX || value < -INT_MAX - 1 ? 'long' : 'int';
}

function parse(json: string): unknown {
  const reviver = (_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === 'number' ? new NumberLiteral(numberKind(value, context?.source ?? String(value))) : value;
  return JSON.parse(json, reviver as Parameters<typeof JSON.parse>[1]);
}

function infer(value: unknown): Shape {
  if (value === null || value === undefined) return { kind: 'any', nullable: true };
  if (value instanceof NumberLiteral) return { kind: value.kind };
  if (Array.isArray(value)) return { kind: 'array', item: value.length ? value.map(infer).reduce(merge) : { kind: 'any' } };
  if (typeof value === 'object') {
    return { kind: 'object', fields: new Map(Object.entries(value).map(([k, v]) => [k, { type: infer(v), optional: false }])) };
  }
  return { kind: typeof value as 'string' | 'boolean' };
}

const NUMERIC = ['int', 'long', 'double'];

function merge(a: Shape, b: Shape): Shape {
  const nullable = a.nullable || b.nullable;
  const withNull = (s: Shape): Shape => (nullable ? { ...s, nullable: true } : s);
  // null e lista vazia não dizem o tipo: vale o do outro lado.
  if (a.kind === 'any' && a.nullable) return withNull(b);
  if (b.kind === 'any' && b.nullable) return withNull(a);
  if (a.kind === 'array' && b.kind === 'array') {
    if (a.item.kind === 'any' && !a.item.nullable) return withNull(b);
    if (b.item.kind === 'any' && !b.item.nullable) return withNull(a);
    return withNull({ kind: 'array', item: merge(a.item, b.item) });
  }
  if (a.kind === 'object' && b.kind === 'object') {
    const fields = new Map<string, Field>();
    for (const [k, f] of a.fields) {
      const other = b.fields.get(k);
      fields.set(k, other ? { type: merge(f.type, other.type), optional: f.optional || other.optional } : { ...f, optional: true });
    }
    for (const [k, f] of b.fields) if (!a.fields.has(k)) fields.set(k, { ...f, optional: true });
    return withNull({ kind: 'object', fields });
  }
  if (a.kind === b.kind) return withNull(a);
  if (NUMERIC.includes(a.kind) && NUMERIC.includes(b.kind)) {
    return withNull({ kind: a.kind === 'double' || b.kind === 'double' ? 'double' : 'long' });
  }
  return withNull({ kind: 'any' });
}

/** Assinatura da forma: duas iguais usam o mesmo tipo. */
function signature(s: Shape): string {
  const base =
    s.kind === 'array' ? `[${signature(s.item)}]`
      : s.kind === 'object' ? `{${[...s.fields].map(([k, f]) => `${JSON.stringify(k)}${f.optional ? '?' : ''}:${signature(f.type)}`).sort().join(',')}}`
        : s.kind;
  return base + (s.nullable ? '|null' : '');
}

/** Tira acento e o que não pode num identificador; o que sobra vira a emenda das palavras (nome-completo → nomeCompleto). */
function identifier(key: string): string {
  const words = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9_]+/).filter(Boolean);
  const joined = words.map((w, i) => (i === 0 ? w : capitalize(w))).join('') || 'campo';
  return /^\d/.test(joined) ? `_${joined}` : joined;
}
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function singularize(str: string): string {
  if (str.endsWith('ies')) return str.slice(0, -3) + 'y';
  if (str.endsWith('s') && !str.endsWith('ss') && !str.endsWith('us') && !str.endsWith('is')) return str.slice(0, -1);
  return str;
}

/** Nome livre em `used` (sem diferenciar maiúsculas, por causa do Delphi e dos arquivos do Java no Windows). */
function free(name: string, used: Set<string>): string {
  let candidate = name;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${name}${n}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

interface NamedType { name: string; fields: Map<string, Field> }

/** Tipos na ordem de dependência (o que é usado vem antes de quem usa) e o nome de cada objeto. */
function nameTypes(root: Shape, rootName: string) {
  const defs: NamedType[] = [];
  const names = new Map<string, string>(); // nome-base + assinatura → nome final
  const used = new Set<string>();
  const nameOf = (s: Shape & { kind: 'object' }, base: string) => names.get(`${base}\n${signature({ ...s, nullable: false })}`)!;

  const visit = (s: Shape, key: string) => {
    if (s.kind === 'array') { visit(s.item, singularize(key)); return; }
    if (s.kind !== 'object') return;
    const base = capitalize(identifier(key));
    const id = `${base}\n${signature({ ...s, nullable: false })}`;
    if (names.has(id)) return;
    names.set(id, free(base, used)); // reservado antes dos filhos: a raiz fica com o nome pedido
    for (const [k, f] of s.fields) visit(f.type, k);
    defs.push({ name: names.get(id)!, fields: s.fields });
  };
  visit(root, rootName);

  /** Escreve um tipo trocando os objetos pelos nomes. */
  const write = (s: Shape, key: string, lang: { list: (item: string) => string; scalar: (k: Shape['kind']) => string; prefix: string }): string => {
    if (s.kind === 'array') return lang.list(write(s.item, singularize(key), lang));
    if (s.kind === 'object') return lang.prefix + nameOf(s, capitalize(identifier(key)));
    return lang.scalar(s.kind);
  };
  return { defs, write };
}

// ---- TypeScript ----------------------------------------------------------
const TS_SCALAR: Record<string, string> = { any: 'any', string: 'string', boolean: 'boolean', int: 'number', long: 'number', double: 'number' };

export function generateTypeScriptInterfaces(jsonString: string, rootName = 'Root'): string {
  const root = infer(parse(jsonString));
  const { defs, write } = nameTypes(root.kind === 'array' ? root.item : root, rootName);
  const lang = { list: (t: string) => (/[ |]/.test(t) ? `(${t})[]` : `${t}[]`), scalar: (k: string) => TS_SCALAR[k], prefix: '' };
  // null dentro da lista também entra no tipo do item: (string | null)[]
  const typed = (s: Shape, key: string): string => {
    const base = s.kind === 'array' ? lang.list(typed(s.item, singularize(key))) : write(s, key, lang);
    return s.nullable && s.kind !== 'any' ? `${base} | null` : base;
  };
  if (defs.length === 0) return `export type ${rootName} = ${typed(root, rootName)};`;
  const keyName = (k: string) => (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k));
  return defs
    .map((d) => `export interface ${d.name} {\n${[...d.fields].map(([k, f]) => `  ${keyName(k)}${f.optional ? '?' : ''}: ${typed(f.type, k)};`).join('\n')}\n}`)
    .reverse() // a raiz primeiro
    .join('\n\n');
}

// ---- Java ----------------------------------------------------------------
const JAVA_SCALAR: Record<string, string> = { any: 'Object', string: 'String', boolean: 'Boolean', int: 'Integer', long: 'Long', double: 'Double' };
const JAVA_RESERVED = new Set(
  ('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import ' +
    'instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null').split(' '),
);

export function generateJavaClasses(jsonString: string, rootName = 'Root'): string {
  const root = infer(parse(jsonString));
  const { defs, write } = nameTypes(root.kind === 'array' ? root.item : root, rootName);
  const lang = { list: (t: string) => `List<${t}>`, scalar: (k: string) => JAVA_SCALAR[k], prefix: '' };
  if (defs.length === 0) return `// O JSON não tem objetos: use ${write(root, rootName, lang)}`;
  let renamed = false;
  const classes = defs.map((d) => {
    const used = new Set<string>();
    const lines = [...d.fields].map(([k, f]) => {
      let name = identifier(k);
      if (JAVA_RESERVED.has(name)) name += '_';
      name = free(name, used);
      const note = name === k ? '' : `    @JsonProperty(${JSON.stringify(k)})\n`;
      if (note) renamed = true;
      return `${note}    private ${write(f.type, k, lang)} ${name};`;
    });
    return `public class ${d.name} {\n${lines.join('\n')}\n\n    // Getters and Setters...\n}`;
  });
  const imports = ['import java.util.List;', ...(renamed ? ['import com.fasterxml.jackson.annotation.JsonProperty;'] : [])];
  return `${imports.join('\n')}\n\n${classes.reverse().join('\n\n')}`;
}

// ---- Delphi --------------------------------------------------------------
const DELPHI_SCALAR: Record<string, string> = { any: 'Variant', string: 'string', boolean: 'Boolean', int: 'Integer', long: 'Int64', double: 'Double' };
const DELPHI_RESERVED = new Set(
  ('and array as asm begin case class const constructor destructor dispinterface div do downto else end except exports file finalization finally for function goto if ' +
    'implementation in inherited initialization inline interface is label library mod nil not object of or out packed procedure program property raise record repeat ' +
    'resourcestring set shl shr string then threadvar to try type unit until uses var while with xor').split(' '),
);

export function generateDelphiClasses(jsonString: string, rootName = 'Root'): string {
  const root = infer(parse(jsonString));
  const { defs, write } = nameTypes(root.kind === 'array' ? root.item : root, rootName);
  const lang = { list: (t: string) => `TArray<${t}>`, scalar: (k: string) => DELPHI_SCALAR[k], prefix: 'T' };
  if (defs.length === 0) return `// O JSON não tem objetos: use ${write(root, rootName, lang)}`;
  const classes = defs.map((d) => {
    const used = new Set<string>();
    const fields: string[] = [];
    const properties: string[] = [];
    for (const [k, f] of d.fields) {
      const name = free(capitalize(identifier(k)), used);
      const type = write(f.type, k, lang);
      fields.push(`    [JSONName('${k.replace(/'/g, "''")}')]\n    F${name}: ${type};`);
      properties.push(`    property ${DELPHI_RESERVED.has(name.toLowerCase()) ? '&' : ''}${name}: ${type} read F${name} write F${name};`);
    }
    return `  T${d.name} = class\n  private\n${fields.join('\n')}\n  public\n${properties.join('\n')}\n  end;`;
  });
  // Em Delphi a classe precisa ser declarada antes de quem a usa: ordem de dependência, com a raiz no fim.
  return `unit TypesGenerated;\n\ninterface\n\nuses\n  System.Generics.Collections, REST.Json.Types;\n\ntype\n${classes.join('\n\n')}\n\nimplementation\n\nend.`;
}
