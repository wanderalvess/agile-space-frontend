import { describe, expect, it } from 'vitest';
import {
  convertData,
  parseErrorPosition,
  processJson,
  processXml,
  processYaml,
  SAMPLE_JSON,
  SAMPLE_XML,
  SAMPLE_YAML,
} from '../format-data';
import { formatSql, SQL_SAMPLE } from '../sql-format';
import { inferSchema, uncheckedKeywords, validate } from '../json-schema';
import { compareJson, generateAssertions } from '../api-contract';
import { decodeBase64, deepDecode, encodeBase64, processUrl, runBase64 } from '../encoding';
import { XLSX_MAX_BYTES, xlsxSizeError } from '../limits';

describe('Estúdio de Dados: formatar', () => {
  it('JSON: formata com 2 e 4 espaços e tabulação, e minifica', () => {
    expect(processJson('{"a":[1,2]}', 'format', 2).output).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(processJson('{"a":1}', 'format', 4).output).toBe('{\n    "a": 1\n}');
    expect(processJson('{"a":1}', 'format', '\t').output).toBe('{\n\t"a": 1\n}');
    expect(processJson('{\n "a": 1\n}', 'minify', 2).output).toBe('{"a":1}');
    expect(processJson('   ', 'format', 2)).toEqual({ output: '', error: null });
  });

  it('JSON: o erro traz linha e coluna, que o painel usa para "Ir para o erro"', () => {
    const r = processJson('{\n  "a": 1,\n  b: 2\n}', 'format', 2);
    expect(r.output).toBe('');
    expect(r.error).toMatch(/linha \d+, coluna \d+/);
    expect(parseErrorPosition(r.error)).toMatchObject({ line: expect.any(Number), col: expect.any(Number) });
    expect(parseErrorPosition('sem posição')).toBeNull();
    expect(parseErrorPosition(null)).toBeNull();
  });

  it('XML: formata, minifica e aponta linha e coluna do erro', () => {
    expect(processXml('<a><b>1</b></a>', 'format').output).toBe('<a>\n  <b>1</b>\n</a>');
    expect(processXml('<a>\n  <b>1</b>\n</a>', 'minify').output).toBe('<a><b>1</b></a>');
    const bad = processXml('<a>\n<b>1</a>', 'format');
    expect(bad.output).toBe('');
    expect(parseErrorPosition(bad.error)).not.toBeNull();
  });

  it('JSON: formatar e minificar não mudam número grande nem casa decimal', () => {
    const text = '{"id":12345678901234567890,"preco":1.50}';
    expect(processJson(text, 'format', 2).output).toBe('{\n  "id": 12345678901234567890,\n  "preco": 1.50\n}');
    expect(processJson(text, 'minify', 2).output).toBe(text);
  });

  it('XML: o valor não ganha espaço, e CDATA, comentário e texto misturado saem como vieram', () => {
    const xml = '<?xml version="1.0"?>\n<a x="1>2"><!-- oi > --><b> 1 </b><c><![CDATA[<x>  </x>]]></c><p>um <i>dois</i> três</p><v> </v><e/></a>';
    expect(processXml(xml, 'format').output).toBe(
      '<?xml version="1.0"?>\n<a x="1>2">\n  <!-- oi > -->\n  <b> 1 </b>\n  <c><![CDATA[<x>  </x>]]></c>\n  <p>um <i>dois</i> três</p>\n  <v> </v>\n  <e/>\n</a>',
    );
    expect(processXml(processXml(xml, 'format').output, 'minify').output).toBe(xml.replace('?>\n', '?>'));
  });

  it('YAML: mantém números como vieram, separa documentos e avisa dos comentários', () => {
    expect(processYaml('cep: 01310\nid: 12345678901234567890\nv: 1.50\n').output).toBe('cep: 01310\nid: 12345678901234567890\nv: 1.50\n');
    expect(processYaml('a: 1\n---\nb: 2\n').output).toBe('a: 1\n---\nb: 2\n');
    expect(processYaml('a: 1 # nota\n').note).toMatch(/comentários/);
    expect(processYaml('a: "x # y"\n').note).toBeUndefined();
  });

  it('YAML: relê e reescreve; erro com linha e coluna', () => {
    expect(processYaml('a:    1\nb:\n  - x', 2).output).toBe('a: 1\nb:\n  - x\n');
    expect(parseErrorPosition(processYaml('a: [1, 2\nb: 3', 2).error)).not.toBeNull();
  });

  it('SQL: palavras-chave em maiúsculas ou como vieram', () => {
    const up = formatSql(SQL_SAMPLE, true);
    expect(up).toContain('SELECT');
    expect(up).toContain('\nFROM');
    expect(up).toContain('GROUP BY');
    expect(formatSql('select a from b', false)).toContain('select');
  });

  it('SQL: não parte nome com acento, operador composto, número científico nem texto com prefixo', () => {
    const one = (sql: string) => formatSql(sql, true).replace(/\s+/g, ' ');
    expect(one('select descrição, t.ação from preço')).toBe('SELECT descrição, t.ação FROM preço');
    expect(one("select d->>'a', d->'b' from t where x = 1e10")).toBe("SELECT d ->> 'a', d -> 'b' FROM t WHERE x = 1e10");
    expect(one("select N'São Paulo', E'a\\n'")).toBe("SELECT N'São Paulo', E'a\\n'");
    expect(one('v := f(p => 1)')).toBe('v := f(p => 1)');
    expect(formatSql('select a from b minus select a from c', true)).toContain('\nMINUS\n');
  });
});

describe('Estúdio de Dados: converter', () => {
  it('os quatro pares que existiam dão a saída de antes', () => {
    expect(JSON.parse(convertData('a: 1\nb: [x, y]\n', 'yaml', 'json').output)).toEqual({ a: 1, b: ['x', 'y'] });
    expect(convertData('{"a":1,"b":[1,2]}', 'json', 'yaml').output).toBe('a: 1\nb:\n  - 1\n  - 2\n');
    expect(JSON.parse(convertData('<r id="7"><n>x</n></r>', 'xml', 'json').output)).toEqual({ r: { '@_id': '7', n: 'x' } });
    expect(convertData('{"r":{"n":"x"}}', 'json', 'xml').output).toContain('<n>x</n>');
  });

  it('número grande e zero à esquerda chegam inteiros ao outro formato', () => {
    expect(convertData('{"id":12345678901234567890,"v":1.50}', 'json', 'yaml').output).toBe('id: 12345678901234567890\nv: 1.50\n');
    expect(convertData('{"r":{"id":12345678901234567890}}', 'json', 'xml').output).toContain('<id>12345678901234567890</id>');
    const nota = '<r><cnpj>01234567000189</cnpj><chave>35200114200166000187550010000000046550000046</chave><cep>01310</cep><n>7</n><v>1.50</v><ok>true</ok></r>';
    expect(JSON.parse(convertData(nota, 'xml', 'json').output).r).toEqual({
      cnpj: '01234567000189', chave: '35200114200166000187550010000000046550000046', cep: '01310', n: 7, v: '1.50', ok: true,
    });
    expect(convertData('id: 12345678901234567890\ncep: 01310\nh: 0x1F\n', 'yaml', 'json').output).toBe('{\n  "id": 12345678901234567890,\n  "cep": "01310",\n  "h": 31\n}');
  });

  it('YAML: aplica a mesclagem (<<) e recusa vários documentos com clareza', () => {
    expect(JSON.parse(convertData('base: &b {x: 1}\nd:\n  <<: *b\n  y: 2\n', 'yaml', 'json').output).d).toEqual({ x: 1, y: 2 });
    expect(convertData('a: 1\n---\nb: 2\n', 'yaml', 'json').error).toMatch(/mais de um documento/);
  });

  it('XML gerado é sempre válido: raiz única, e nome de campo impossível vira erro', () => {
    expect(convertData('{"a":1,"b":[1,2]}', 'json', 'xml').output).toBe('<raiz>\n  <a>1</a>\n  <b>1</b>\n  <b>2</b>\n</raiz>');
    expect(convertData('[1,2]', 'json', 'xml').output).toBe('<raiz>\n  <item>1</item>\n  <item>2</item>\n</raiz>');
    expect(convertData('{"r":{"@_ok":true}}', 'json', 'xml').output).toContain('ok="true"');
    expect(convertData('{"r":{"nome completo":1}}', 'json', 'xml').error).toMatch(/nome de campo/);
  });

  it('YAML e XML passam pelo JSON', () => {
    expect(convertData('r:\n  n: x\n', 'yaml', 'xml').output).toContain('<n>x</n>');
    expect(convertData('<r><nome>x</nome></r>', 'xml', 'yaml').output).toBe('r:\n  nome: x\n');
  });

  it('erros por formato de origem', () => {
    expect(convertData('{a', 'json', 'yaml').error).toMatch(/JSON inválido/);
    expect(convertData('<a><b></a>', 'xml', 'json').error).toMatch(/XML inválido na linha/);
    expect(convertData('a: [1', 'yaml', 'json').error).toMatch(/YAML inválido/);
  });

  it('mesmo formato devolve o texto; vazio devolve vazio; os exemplos convertem', () => {
    expect(convertData('x', 'json', 'json').output).toBe('x');
    expect(convertData('', 'json', 'xml')).toEqual({ output: '', error: null });
    expect(convertData(SAMPLE_JSON, 'json', 'yaml').error).toBeNull();
    expect(convertData(SAMPLE_XML, 'xml', 'json').error).toBeNull();
    expect(convertData(SAMPLE_YAML, 'yaml', 'xml').error).toBeNull();
  });
});

describe('Estúdio de Dados: schema', () => {
  it('gera o schema do exemplo e valida o payload', () => {
    const schema = inferSchema({ id: 1, nome: 'x', tags: ['a'] }) as Record<string, unknown>;
    expect(schema).toMatchObject({ type: 'object', required: ['id', 'nome', 'tags'] });
    expect(validate(schema, { id: 1, nome: 'y', tags: ['b'] })).toEqual([]);
    const errs = validate(schema, { id: 'um', nome: 'y' });
    expect(errs.map((e) => e.path).sort()).toEqual(['id', 'tags']);
  });
});

describe('Validador de schema: regras que passavam em branco', () => {
  const ok = (schema: unknown, data: unknown) => validate(schema, data).length === 0;

  it('segue $ref do próprio schema, inclusive circular', () => {
    const schema = {
      definitions: { no: { type: 'object', required: ['v'], properties: { v: { type: 'integer' }, filhos: { type: 'array', items: { $ref: '#/definitions/no' } } } } },
      $ref: '#/definitions/no',
    };
    expect(ok(schema, { v: 1, filhos: [{ v: 2 }] })).toBe(true);
    expect(validate(schema, { v: 1, filhos: [{ v: 'x' }] }).map((e) => e.path)).toEqual(['filhos[0].v']);
    expect(validate({ $ref: '#/definitions/nada' }, 1)[0].message).toMatch(/não encontrada/);
    expect(ok({ $ref: '#' }, 1)).toBe(true); // não entra em laço
  });

  it('allOf, not, if/then/else, additionalProperties com schema e patternProperties', () => {
    expect(ok({ allOf: [{ type: 'integer' }, { minimum: 5 }] }, 3)).toBe(false);
    expect(ok({ not: { type: 'string' } }, 'x')).toBe(false);
    const cond = { if: { properties: { t: { const: 'pj' } } }, then: { required: ['cnpj'] }, else: { required: ['cpf'] } };
    expect(ok(cond, { t: 'pj', cpf: '1' })).toBe(false);
    expect(ok(cond, { t: 'pf', cpf: '1' })).toBe(true);
    expect(ok({ additionalProperties: { type: 'number' } }, { a: 'x' })).toBe(false);
    expect(ok({ patternProperties: { '^x-': { type: 'string' } }, additionalProperties: false }, { 'x-a': 'ok' })).toBe(true);
  });

  it('múltiplo com decimal, emoji conta 1, ordem dos campos não importa e "constructor" não conta como presente', () => {
    expect(ok({ multipleOf: 0.1 }, 0.3)).toBe(true);
    expect(ok({ multipleOf: 0.01 }, 19.99)).toBe(true);
    expect(ok({ multipleOf: 0.1 }, 0.35)).toBe(false);
    expect(ok({ maxLength: 1 }, '😀')).toBe(true);
    expect(ok({ const: { a: 1, b: 2 } }, { b: 2, a: 1 })).toBe(true);
    expect(ok({ required: ['constructor'] }, {})).toBe(false);
  });

  it('lista o que não confere, sem confundir nome de campo com regra', () => {
    expect(uncheckedKeywords({ properties: { format: { type: 'string', format: 'date' } }, propertyNames: {} })).toEqual(['format', 'propertyNames']);
    expect(uncheckedKeywords({ properties: { format: { type: 'string' } } })).toEqual([]);
  });
});

describe('Diff: contrato de API', () => {
  it('ordem dos campos não é divergência, e raiz que não é objeto não quebra', () => {
    expect(compareJson('{"a":{"x":1,"y":2}}', '{"a":{"y":2,"x":1}}').items[0].kind).toBe('same');
    expect(compareJson('null', 'null').items[0].kind).toBe('same');
    expect(compareJson('null', '{"a":1}').items[0].kind).toBe('changed');
    expect(compareJson('[1]', '{"0":1}').items[0].kind).toBe('changed');
  });

  it('asserções com nome de campo difícil são código válido', () => {
    const payload = JSON.stringify({ 'nome-completo': 'x', "d'água": 'y', 'a.b': 1, nulo: null });
    const postman = generateAssertions(payload, 'postman').text;
    expect(postman).toContain("responseData['nome-completo']");
    expect(postman).toContain("to.be.a('number')");
    for (const fw of ['postman', 'cypress', 'playwright'] as const) {
      const code = generateAssertions(payload, fw).text;
      expect(() => new Function(`return async () => {${code}\n}`)).not.toThrow();
    }
    expect(generateAssertions(payload, 'playwright').text).toContain("toHaveProperty(['a.b'])");
    expect(generateAssertions('[{"id":1}]', 'postman').text).toContain('pm.response.json()[0]');
    expect(generateAssertions('null', 'postman').error).toMatch(/objeto ou uma lista/);
  });

  it('compara o primeiro nível e gera asserções', () => {
    const r = compareJson('{"a":1,"b":2}', '{"a":2,"c":3}');
    expect(r.items.map((i) => i.kind).sort()).toEqual(['added', 'changed', 'missing']);
    expect(compareJson('{"a":1}', '{"a":1}').items[0].kind).toBe('same');
    expect(compareJson('{', '{}').error).toMatch(/JSON inválido/);
    expect(generateAssertions('{"ok":true,"nome":"x"}', 'postman').text).toContain("pm.expect(responseData.ok).to.be.a('boolean')");
    expect(generateAssertions('{"ok":true}', 'cypress').text).toContain("to.have.property('ok')");
    expect(generateAssertions('{"ok":true}', 'playwright').text).toContain("toHaveProperty('ok')");
    expect(generateAssertions('nada', 'postman').error).toMatch(/JSON inválido/);
  });
});

describe('Codificação', () => {
  it('Base64 ida e volta com acentos, URL-safe e erro', () => {
    expect(decodeBase64(encodeBase64('ação ✓'))).toBe('ação ✓');
    expect(encodeBase64('???>>>', true)).not.toMatch(/[+/=]/);
    expect(decodeBase64(encodeBase64('???>>>', true))).toBe('???>>>');
    expect(runBase64(encodeBase64('{"a":1}'), 'decode')).toMatchObject({ kind: 'json', output: '{\n  "a": 1\n}' });
    expect(runBase64('@@@', 'decode').error).toMatch(/Base64 inválido/);
    expect(runBase64('', 'decode')).toEqual({ output: '', error: null, kind: 'texto' });
  });

  it('URL: valor x URL completa, "+" como espaço e erro', () => {
    expect(processUrl('a b&c', 'encode', 'component', false).output).toBe('a%20b%26c');
    expect(processUrl('https://x.com/a b?q=ç', 'encode', 'url', false).output).toBe('https://x.com/a%20b?q=%C3%A7');
    expect(processUrl('a+b%20c', 'decode', 'component', true).output).toBe('a b c');
    expect(processUrl('a+b', 'decode', 'component', false).output).toBe('a+b');
    expect(processUrl('%E0%A4%A', 'decode', 'component', false).error).toMatch(/inválida/);
  });

  it('Camadas: URL, Base64 e JSON em cadeia, com campos Base64 dentro do JSON', () => {
    const inner = encodeBase64('{"usuario":"maria","perfil":"PO","obs":"conteúdo interno"}');
    const r = deepDecode(encodeURIComponent(JSON.stringify({ id: 1, payload: inner })));
    expect(r.layers.map((l) => l.kind)).toEqual(['URL', 'JSON']);
    expect(JSON.parse(r.output).payload).toEqual({ usuario: 'maria', perfil: 'PO', obs: 'conteúdo interno' });
    expect(deepDecode('texto simples e legível').layers).toEqual([]);
  });
});

describe('Planilha para CSV: limite de tamanho', () => {
  it('aceita até 20 MB e recusa acima com mensagem', () => {
    expect(XLSX_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(xlsxSizeError(XLSX_MAX_BYTES)).toBeNull();
    expect(xlsxSizeError(1000)).toBeNull();
    expect(xlsxSizeError(XLSX_MAX_BYTES + 1)).toMatch(/limite é 20 MB/);
    expect(xlsxSizeError(25 * 1024 * 1024)).toContain('25,0 MB');
  });
});
