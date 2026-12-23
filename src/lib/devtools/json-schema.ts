// Geração e validação de JSON Schema (subset do draft-07) do DevTools.

import { stableJson } from './stable-json';

export type Json = unknown;
export interface ValidationError { path: string; message: string }

// ---- Geração de schema a partir de um exemplo ---------------------------
// Todas as propriedades vistas viram "required"; arrays heterogêneos usam anyOf.
function typeOf(v: Json): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

export function inferSchema(v: Json): Record<string, unknown> {
  const t = typeOf(v);
  if (t === 'object') {
    const obj = v as Record<string, Json>;
    return { type: 'object', properties: Object.fromEntries(Object.entries(obj).map(([k, val]) => [k, inferSchema(val)])), required: Object.keys(obj) };
  }
  if (t === 'array') {
    const arr = v as Json[];
    if (arr.length === 0) return { type: 'array' };
    const distinct = new Set(arr.map(x => JSON.stringify(inferSchema(x))));
    const list = [...distinct].map(s => JSON.parse(s));
    return { type: 'array', items: list.length === 1 ? list[0] : { anyOf: list } };
  }
  return { type: t };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// ---- Validador (subset do draft-07) -------------------------------------
function matchesType(expected: string, data: Json): boolean {
  const actual = typeOf(data);
  return expected === actual || (expected === 'number' && actual === 'integer');
}

const has = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
/** Tamanho em caracteres de verdade: um emoji conta 1, como manda o padrão. */
const textLength = (s: string) => [...s].length;
/** 0.3 é múltiplo de 0.1, apesar de 0.3 % 0.1 dar 0.0999 em ponto flutuante. */
function isMultiple(value: number, of: number): boolean {
  const q = value / of;
  return Math.abs(q - Math.round(q)) <= Number.EPSILON * Math.max(1, Math.abs(q)) * 4;
}

/** Só referências dentro do próprio schema (#, #/definitions/X, #/$defs/X). undefined = não achou. */
function resolveRef(ref: string, root: Json): Json | undefined {
  if (ref === '#') return root;
  if (!ref.startsWith('#/')) return undefined;
  let cur: any = root;
  for (const part of ref.slice(2).split('/')) {
    let key = part;
    try { key = decodeURIComponent(part); } catch { /* % solto: usa como veio */ }
    key = key.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !has(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

const IGNORED = ['format', 'dependencies', 'dependentRequired', 'dependentSchemas', 'propertyNames', 'prefixItems', 'unevaluatedProperties', 'unevaluatedItems', '$dynamicRef', '$recursiveRef', 'contentEncoding', 'contentMediaType'];

/** Regras do schema que esta ferramenta não confere: a tela avisa, em vez de dizer "válido" sem ter olhado. */
export function uncheckedKeywords(schema: Json): string[] {
  const found = new Set<string>();
  const walk = (node: any, isMap = false) => {
    if (Array.isArray(node)) { node.forEach((n) => walk(n)); return; }
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      // Dentro de properties/definitions as chaves são nomes de campo, não regras.
      if (isMap) { walk(value); continue; }
      if (IGNORED.includes(key)) found.add(key);
      if (key === 'enum' || key === 'const' || key === 'default' || key === 'examples') continue;
      walk(value, ['properties', 'patternProperties', 'definitions', '$defs'].includes(key));
    }
  };
  walk(schema);
  return [...found].sort();
}

export function validate(schema: Json, data: Json, path = '', root: Json = schema, openRefs: string[] = []): ValidationError[] {
  if (schema === false) return [{ path, message: 'Este valor não é permitido pelo schema' }];
  if (!schema || typeof schema !== 'object') return [];
  const s = schema as Record<string, any>;
  const errors: ValidationError[] = [];
  const at = (msg: string, p = path) => errors.push({ path: p, message: msg });
  const child = (key: string) => (path ? `${path}.${key}` : key);
  // Mesmo valor (allOf, anyOf...): leva as referências abertas, para um $ref circular não rodar para sempre.
  const same = (sub: Json) => validate(sub, data, path, root, openRefs);

  if (typeof s.$ref === 'string') {
    if (openRefs.includes(s.$ref)) return [];
    const target = resolveRef(s.$ref, root);
    if (target === undefined) return [{ path, message: `Referência não encontrada no schema: ${s.$ref}` }];
    errors.push(...validate(target, data, path, root, [...openRefs, s.$ref]));
  }

  if (s.type) {
    const expected: string[] = Array.isArray(s.type) ? s.type : [s.type];
    if (!expected.some(t => matchesType(t, data))) {
      at(`Esperava tipo "${expected.join(' ou ')}", mas recebeu "${typeOf(data)}"`);
      return errors; // sem o tipo certo, o resto não faz sentido
    }
  }
  if (Array.isArray(s.enum) && !s.enum.some((e: Json) => stableJson(e) === stableJson(data))) {
    at(`Valor deve ser um de: ${JSON.stringify(s.enum)}`);
  }
  if (has(s, 'const') && stableJson(s.const) !== stableJson(data)) at(`Valor deve ser igual a ${JSON.stringify(s.const)}`);

  if (Array.isArray(s.allOf)) s.allOf.forEach((sub: Json) => errors.push(...same(sub)));
  if (Array.isArray(s.anyOf) && !s.anyOf.some((sub: Json) => same(sub).length === 0)) at('Não atende a nenhuma das opções (anyOf)');
  if (Array.isArray(s.oneOf)) {
    const n = s.oneOf.filter((sub: Json) => same(sub).length === 0).length;
    if (n !== 1) at(`Deve atender exatamente uma das opções (oneOf); atendeu ${n}`);
  }
  if (s.not !== undefined && same(s.not).length === 0) at('Atende a uma regra que o schema proíbe (not)');
  if (s.if !== undefined) {
    const branch = same(s.if).length === 0 ? s.then : s.else;
    if (branch !== undefined) errors.push(...same(branch));
  }

  if (typeOf(data) === 'object') {
    const obj = data as Record<string, Json>;
    const keys = Object.keys(obj);
    for (const req of Array.isArray(s.required) ? s.required : []) {
      if (!has(obj, req)) at('Propriedade obrigatória ausente', child(req));
    }
    if (s.minProperties !== undefined && keys.length < s.minProperties) at(`Deve ter no mínimo ${s.minProperties} propriedades`);
    if (s.maxProperties !== undefined && keys.length > s.maxProperties) at(`Deve ter no máximo ${s.maxProperties} propriedades`);
    const props = s.properties ?? {};
    const patterns: [RegExp, Json][] = [];
    for (const [source, sub] of Object.entries(s.patternProperties ?? {})) {
      try { patterns.push([new RegExp(source, 'u'), sub]); } catch { at(`Padrão regex inválido no schema: ${source}`); }
    }
    for (const key of keys) {
      const known = has(props, key);
      if (known) errors.push(...validate(props[key], obj[key], child(key), root));
      const matching = patterns.filter(([re]) => re.test(key));
      matching.forEach(([, sub]) => errors.push(...validate(sub, obj[key], child(key), root)));
      if (known || matching.length > 0) continue;
      if (s.additionalProperties === false) at('Propriedade não permitida', child(key));
      else if (s.additionalProperties && typeof s.additionalProperties === 'object') errors.push(...validate(s.additionalProperties, obj[key], child(key), root));
    }
  }

  if (Array.isArray(data)) {
    if (Array.isArray(s.items)) {
      // Lista por posição: cada item tem o seu schema; o que passar disso segue additionalItems.
      data.forEach((item, i) => {
        const sub = i < s.items.length ? s.items[i] : s.additionalItems;
        if (sub !== undefined) errors.push(...validate(sub, item, `${path}[${i}]`, root));
      });
    } else if (s.items !== undefined) {
      data.forEach((item, i) => errors.push(...validate(s.items, item, `${path}[${i}]`, root)));
    }
    if (s.contains !== undefined && !data.some((item) => validate(s.contains, item, path, root).length === 0)) at('Nenhum item atende à regra contains');
    if (s.minItems !== undefined && data.length < s.minItems) at(`Deve conter no mínimo ${s.minItems} itens`);
    if (s.maxItems !== undefined && data.length > s.maxItems) at(`Deve conter no máximo ${s.maxItems} itens`);
    if (s.uniqueItems && new Set(data.map(stableJson)).size !== data.length) at('Os itens devem ser únicos');
  }

  if (typeof data === 'string') {
    if (s.minLength !== undefined && textLength(data) < s.minLength) at(`Comprimento mínimo de ${s.minLength} caracteres`);
    if (s.maxLength !== undefined && textLength(data) > s.maxLength) at(`Comprimento máximo de ${s.maxLength} caracteres`);
    if (s.pattern) {
      try {
        if (!new RegExp(s.pattern).test(data)) at(`Valor não condiz com o padrão: ${s.pattern}`);
      } catch {
        at(`Padrão regex inválido no schema: ${s.pattern}`);
      }
    }
  }

  if (typeof data === 'number') {
    if (s.minimum !== undefined && data < s.minimum) at(`Deve ser maior ou igual a ${s.minimum}`);
    if (s.maximum !== undefined && data > s.maximum) at(`Deve ser menor ou igual a ${s.maximum}`);
    if (typeof s.exclusiveMinimum === 'number' && data <= s.exclusiveMinimum) at(`Deve ser maior que ${s.exclusiveMinimum}`);
    if (typeof s.exclusiveMaximum === 'number' && data >= s.exclusiveMaximum) at(`Deve ser menor que ${s.exclusiveMaximum}`);
    if (s.multipleOf && !isMultiple(data, s.multipleOf)) at(`Deve ser múltiplo de ${s.multipleOf}`);
  }
  return errors;
}
