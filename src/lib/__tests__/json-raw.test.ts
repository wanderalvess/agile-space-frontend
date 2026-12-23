import { describe, expect, it } from 'vitest';
import { rawProperty, reindentJson } from '../json-raw';

describe('reindentJson', () => {
  it('dá o mesmo desenho do JSON.stringify', () => {
    const value = { a: [1, 2, { b: null }], vazio: {}, lista: [], t: 'x: {y}, "z" \\ ', n: -1.5, ok: true };
    const text = JSON.stringify(value);
    for (const indent of [2, 4, '\t']) expect(reindentJson(text, indent)).toBe(JSON.stringify(value, null, indent));
    expect(reindentJson(JSON.stringify(value, null, 4))).toBe(text);
    expect(reindentJson('"só texto"', 2)).toBe('"só texto"');
  });

  it('não altera número grande, zeros à direita nem escapes', () => {
    expect(reindentJson('{ "id" : 12345678901234567890, "v":1.50, "e":1E3, "u":"\\u00e7" }')).toBe('{"id":12345678901234567890,"v":1.50,"e":1E3,"u":"\\u00e7"}');
  });
});

describe('rawProperty', () => {
  it('devolve o pedaço cru do valor', () => {
    const text = '{"success": true, "output": {"id": 12345678901234567890, "output": [1.0]}, "ms": 3}';
    expect(rawProperty(text, 'output')).toBe('{"id": 12345678901234567890, "output": [1.0]}');
    expect(rawProperty(text, 'success')).toBe('true');
    expect(rawProperty(text, 'ms')).toBe('3');
    expect(rawProperty(text, 'id')).toBeNull();
    expect(rawProperty('[1]', 'a')).toBeNull();
    expect(rawProperty('{"a":"x,}y"}', 'a')).toBe('"x,}y"');
    expect(rawProperty('{"a":1,"a":{"b":2}}', 'a')).toBe('{"b":2}');
  });
});
