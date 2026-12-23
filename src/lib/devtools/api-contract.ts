/**
 * Contrato de API: compara a resposta esperada com a recebida (primeiro nível) e gera asserções.
 */
import { stableJson } from './stable-json';

export type Framework = 'postman' | 'cypress' | 'playwright';

export interface DiffItem {
  kind: 'missing' | 'changed' | 'added' | 'same';
  text: string;
}

export const SAMPLE_EXPECTED = `{\n  "status": "success",\n  "code": 200,\n  "data": {\n    "id": "USR-101",\n    "name": "Ana Silva",\n    "role": "QA Lead"\n  }\n}`;
export const SAMPLE_ACTUAL = `{\n  "status": "success",\n  "code": 200,\n  "data": {\n    "id": "USR-101",\n    "name": "Ana Silva",\n    "role": "QA Engineer",\n    "newField": true\n  }\n}`;
export const SAMPLE_PAYLOAD = `{\n  "id": "USR-999",\n  "active": true,\n  "items": ["item1", "item2"]\n}`;

// Comparação de primeiro nível, igual à ferramenta antiga.
export function compareJson(expected: string, actual: string): { items: DiffItem[]; error: string | null } {
  try {
    const obj1 = JSON.parse(expected);
    const obj2 = JSON.parse(actual);
    const isContainer = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
    // Raiz que não é objeto nem lista (texto, número, null), ou uma de cada tipo: não há campo para comparar.
    if (!isContainer(obj1) || !isContainer(obj2) || Array.isArray(obj1) !== Array.isArray(obj2)) {
      return stableJson(obj1) === stableJson(obj2)
        ? { items: [{ kind: 'same', text: 'Os JSONs são idênticos.' }], error: null }
        : { items: [{ kind: 'changed', text: `O valor raiz mudou: esperado ${JSON.stringify(obj1)} vs atual ${JSON.stringify(obj2)}` }], error: null };
    }
    const items: DiffItem[] = [];
    Object.keys(obj1).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(obj2, k)) items.push({ kind: 'missing', text: `Campo ausente na resposta atual: "${k}"` });
      else if (stableJson(obj1[k]) !== stableJson(obj2[k])) {
        items.push({ kind: 'changed', text: `Divergência no valor da chave "${k}": esperado ${JSON.stringify(obj1[k])} vs atual ${JSON.stringify(obj2[k])}` });
      }
    });
    Object.keys(obj2).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(obj1, k)) items.push({ kind: 'added', text: `Campo novo na resposta atual: "${k}" (valor: ${JSON.stringify(obj2[k])})` });
    });
    if (items.length === 0) items.push({ kind: 'same', text: 'Os JSONs são idênticos em estrutura e valores de primeiro nível.' });
    return { items, error: null };
  } catch {
    return { items: [], error: 'JSON inválido: verifique se os dois textos estão em formato JSON válido.' };
  }
}

/** Texto entre aspas simples, com o que quebraria o código escapado. */
const quoted = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
/** responseData.nome, ou responseData['nome-com-hífen'] quando o nome não serve depois do ponto. */
const member = (key: string) => (/^[A-Za-z_$][\w$]*$/.test(key) ? `responseData.${key}` : `responseData[${quoted(key)}]`);
const POSTMAN_TYPES: Record<string, [string, string]> = {
  string: ['string válida', "to.be.a('string')"],
  boolean: ['booleano', "to.be.a('boolean')"],
  number: ['número', "to.be.a('number')"],
  array: ['array', "to.be.an('array')"],
  object: ['objeto', "to.be.an('object')"],
};

export function generateAssertions(payload: string, framework: Framework): { text: string; error: string | null } {
  try {
    const root = JSON.parse(payload);
    if (root === null || typeof root !== 'object') return { text: '', error: 'Cole um objeto ou uma lista JSON: um valor solto não tem campos para conferir.' };
    // Lista: as asserções valem para o primeiro item, que é o que a resposta sempre traz.
    const isList = Array.isArray(root);
    const obj: Record<string, unknown> = isList ? (root[0] && typeof root[0] === 'object' ? root[0] : {}) : root;
    const lines: string[] = [];
    if (framework === 'postman') {
      lines.push('// Testes de Asserção - Postman / Newman');
      lines.push('pm.test("Status code é 200", function () {');
      lines.push('    pm.response.to.have.status(200);');
      lines.push('});');
      lines.push('');
      lines.push(`const responseData = pm.response.json()${isList ? '[0]' : ''};`);
      Object.entries(obj).forEach(([key, val]) => {
        if (val === null) return; // null não diz o tipo do campo
        const [label, check] = POSTMAN_TYPES[Array.isArray(val) ? 'array' : typeof val];
        lines.push(`pm.test(${JSON.stringify(`Campo ${key} é ${label}`)}, function () {`);
        lines.push(`    pm.expect(${member(key)}).${check};`);
        lines.push(`});`);
      });
    } else if (framework === 'cypress') {
      lines.push('// Asserções para Cypress API (cy.request)');
      lines.push('cy.request("GET", "/api/endpoint").then((response) => {');
      lines.push('  expect(response.status).to.eq(200);');
      Object.keys(obj).forEach((key) => lines.push(`  expect(response.body${isList ? '[0]' : ''}).to.have.property(${quoted(key)});`));
      lines.push('});');
    } else {
      lines.push('// Asserções para Playwright API Testing (request.get)');
      lines.push('const response = await request.get("/api/endpoint");');
      lines.push('expect(response.status()).toBe(200);');
      lines.push('const body = await response.json();');
      Object.keys(obj).forEach((key) => lines.push(
        // Com ponto ou colchete no nome, o Playwright leria um caminho: a forma em lista é o nome exato.
        `expect(body${isList ? '[0]' : ''}).toHaveProperty(${/[.[\]]/.test(key) ? `[${quoted(key)}]` : quoted(key)});`,
      ));
    }
    return { text: lines.join('\n'), error: null };
  } catch {
    return { text: '', error: 'JSON inválido: insira um payload JSON válido para gerar as asserções.' };
  }
}
