import { describe, expect, it } from 'vitest';
import { buildUrl, generateSnippet, parseCurl, shellTokenize } from '../http-request';

describe('http-request', () => {
  it('tokeniza aspas e continuação de linha', () => {
    expect(shellTokenize(`curl -H 'A: b c' \\\n "x y"`)).toEqual(['curl', '-H', 'A: b c', 'x y']);
  });
  it('parseia cURL com header, corpo e query', () => {
    const r = parseCurl(`curl -X POST 'https://api.ex.com/v1/a?x=1&y=2' -H 'Content-Type: application/json' -d '{"a":1}'`)!;
    expect(r.method).toBe('POST');
    expect(r.url).toBe('https://api.ex.com/v1/a');
    expect(r.params.map(p => [p.key, p.value])).toEqual([['x', '1'], ['y', '2']]);
    expect(r.headers[0].key).toBe('Content-Type');
    expect(JSON.parse(r.body)).toEqual({ a: 1 });
  });
  it('-d sem -X vira POST; sem URL devolve null', () => {
    expect(parseCurl(`curl https://a.com -d x=1`)!.method).toBe('POST');
    expect(parseCurl('curl -s')).toBeNull();
  });
  it('monta URL com params', () => {
    expect(buildUrl('https://a.com?z=1', [{ id: '1', key: 'a', value: 'b c' }])).toBe('https://a.com?z=1&a=b+c');
  });
  it('cURL gerado não deixa o terminal mexer no valor', () => {
    const m = { method: 'POST', url: 'https://a.com?x=$HOME', headers: { A: 'it\'s "$X"' }, body: '@x' };
    const curl = generateSnippet('curl', m);
    expect(curl).toContain(`'https://a.com?x=$HOME'`);
    // ida e volta: o que foi gerado é lido de novo com os mesmos valores
    const back = parseCurl(curl)!;
    expect(back.headers.find((x) => x.key === 'A')!.value).toBe('it\'s "$X"');
    expect(back.body).toBe('@x');
    expect(generateSnippet('curl', { method: 'HEAD', url: 'https://a.com', headers: {}, body: '' })).toBe("curl -I 'https://a.com'");
  });
  it('importa -G, -I, --json, --data-urlencode e usuário com acento', () => {
    const g = parseCurl(`curl -G https://a.com/b --data-urlencode "q=pão & café" -d n=1`)!;
    expect([g.method, g.body]).toEqual(['GET', '']);
    expect(g.params.map((p) => [p.key, p.value])).toEqual([['q', 'pão & café'], ['n', '1']]);
    expect(parseCurl('curl -I https://a.com')!.method).toBe('HEAD');
    const j = parseCurl(`curl https://a.com --json '{"id":12345678901234567890}'`)!;
    expect(j.method).toBe('POST');
    expect(j.headers.map((x) => `${x.key}: ${x.value}`)).toEqual(['Accept: application/json', 'Content-Type: application/json']);
    expect(j.body).toContain('12345678901234567890');
    expect(parseCurl('curl https://a.com -d x=1')!.headers[0].value).toBe('application/x-www-form-urlencoded');
    const auth = parseCurl('curl -u "joão:€" https://a.com')!.headers[0].value;
    expect(Buffer.from(auth.replace('Basic ', ''), 'base64').toString('utf8')).toBe('joão:€');
  });
  it('fetch e axios não perdem número grande do corpo', () => {
    const m = { method: 'POST', url: 'https://a.com', headers: {}, body: '{"id":12345678901234567890}' };
    expect(generateSnippet('fetch', m)).toContain('12345678901234567890');
    expect(generateSnippet('axios', m)).toContain('12345678901234567890');
  });
  it('gera snippets', () => {
    const m = { method: 'POST', url: 'https://a.com', headers: { A: 'b' }, body: '{"a":1}' };
    expect(generateSnippet('curl', m)).toContain(`--data-raw '{"a":1}'`);
    expect(generateSnippet('fetch', m)).toContain('JSON.stringify(');
    expect(generateSnippet('java', m)).toContain('BodyPublishers.ofString');
    expect(generateSnippet('python', m)).toContain('requests.request("POST", url, headers=headers, data=payload)');
  });
});
