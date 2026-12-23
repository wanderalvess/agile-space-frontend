import { generateDelphiClasses, generateJavaClasses, generateTypeScriptInterfaces } from '../generators';

const json = JSON.stringify({ id: 1, nota: 2.5, tarefas: [{ chave: 'A' }], dono: { nome: 'x' } });

describe('type-generator', () => {
  it('typescript', () => {
    const out = generateTypeScriptInterfaces(json);
    expect(out).toContain('export interface Root');
    expect(out).toContain('tarefas: Tarefa[];');
    expect(out).toContain('export interface Dono');
  });
  it('java', () => {
    const out = generateJavaClasses(json);
    expect(out).toContain('private Integer id;');
    expect(out).toContain('private Double nota;');
    expect(out).toContain('List<Tarefa>');
  });
  it('delphi usa TRoot (sem T duplo)', () => {
    const out = generateDelphiClasses(json);
    expect(out).toContain('TRoot = class');
    expect(out).not.toContain('TTRoot');
  });
  it('mesmo nome com estruturas diferentes vira dois tipos; iguais reaproveitam', () => {
    const j = JSON.stringify({ a: { item: { x: 1 } }, b: { item: { y: 'z' } }, c: { item: { x: 2 } } });
    const ts = generateTypeScriptInterfaces(j);
    expect(ts).toContain('export interface Item {\n  x: number;\n}');
    expect(ts).toContain('export interface Item2 {\n  y: string;\n}');
    expect(ts.match(/export interface Item/g)).toHaveLength(2);
    expect(ts).toContain('export interface B {\n  item: Item2;\n}');
    expect(generateJavaClasses(j)).toContain('public class Item2');
    expect(generateDelphiClasses(j)).toContain('TItem2 = class');
  });
  it('olha todos os itens da lista: campo que falta é opcional, null não apaga o tipo', () => {
    const ts = generateTypeScriptInterfaces('{"itens":[{"id":1,"obs":null},{"id":2,"obs":"x","extra":true}],"mix":["a",null]}');
    expect(ts).toContain('obs: string | null;');
    expect(ts).toContain('extra?: boolean;');
    expect(ts).toContain('mix: (string | null)[];');
  });
  it('número grande é Long/Int64 e 1.0 é decimal', () => {
    const j = '{"id":35200114200166,"n":7,"v":1.0}';
    expect(generateJavaClasses(j)).toContain('private Long id;');
    expect(generateJavaClasses(j)).toContain('private Double v;');
    expect(generateDelphiClasses(j)).toContain('FId: Int64;');
  });
  it('nome que não serve na linguagem é trocado e mantém o nome do JSON', () => {
    const j = JSON.stringify({ 'nome-completo': 'x', class: 'y', 'descrição': 'z', type: 't', '1a': 1, 'a"b': 2 });
    const java = generateJavaClasses(j);
    expect(java).toContain('@JsonProperty("nome-completo")\n    private String nomeCompleto;');
    expect(java).toContain('private String class_;');
    expect(java).toContain('private String descricao;');
    expect(java).toContain('import com.fasterxml.jackson.annotation.JsonProperty;');
    expect(generateDelphiClasses(j)).toContain('property &Type: string');
    expect(generateTypeScriptInterfaces(j)).toContain('"a\\"b": number;');
  });
  it('Delphi declara cada classe antes de usar', () => {
    const out = generateDelphiClasses(json);
    expect(out.indexOf('TDono = class')).toBeLessThan(out.indexOf('TRoot = class'));
  });
  it('lista de valores simples na raiz', () => {
    expect(generateTypeScriptInterfaces('[1,2]')).toBe('export type Root = number[];');
    expect(generateTypeScriptInterfaces('"x"')).toBe('export type Root = string;');
  });
  it('JSON inválido lança erro', () => {
    expect(() => generateTypeScriptInterfaces('{x')).toThrow();
  });
});
