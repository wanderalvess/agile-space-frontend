import { describe, expect, it } from 'vitest';
import { htmlToMarkdown, htmlToPlainText } from '../knowledge-export';

describe('htmlToMarkdown', () => {
  it('título e parágrafo com atributos ou em várias linhas', () => {
    expect(htmlToMarkdown('<h2 class="x">Título</h2>\n<p style="a">Um\n <strong>texto</strong> <em>aqui</em></p>')).toBe('## Título\n\nUm **texto** *aqui*');
  });
  it('mantém links e descarta endereço perigoso', () => {
    expect(htmlToMarkdown('<p><a href="https://a.com/x?a=1&amp;b=2" target="_blank">doc</a></p>')).toBe('[doc](https://a.com/x?a=1&b=2)');
    expect(htmlToMarkdown('<a href="javascript:alert(1)">x</a>')).toBe('x');
  });
  it('listas numeradas e aninhadas', () => {
    expect(htmlToMarkdown('<ol><li><p>um</p></li><li>dois<ul><li>a</li><li>b</li></ul></li></ol>')).toBe('1. um\n2. dois\n   - a\n   - b');
  });
  it('bloco de código com linguagem preserva recuo e entidades', () => {
    expect(htmlToMarkdown('<pre class="p"><code class="language-java">if (a &lt; b) {\n  x();\n\n\n  y();\n}</code></pre>'))
      .toBe('```java\nif (a < b) {\n  x();\n\n\n  y();\n}\n```');
  });
  it('tabela vira tabela', () => {
    expect(htmlToMarkdown('<table><tbody><tr><th>A</th><th>B</th></tr><tr><td><p>1</p></td><td>x|y</td></tr></tbody></table>')).toBe('| A | B |\n| --- | --- |\n| 1 | x\\|y |');
  });
  it('entidade inválida não derruba e a escapada duas vezes continua texto', () => {
    expect(htmlToMarkdown('<p>&#99999999; &amp;lt; a&ccedil;&atilde;o &nbsp;</p>')).toBe('&#99999999; &lt; ação');
  });
  it('script e estilo não vão para o texto; ">" dentro de atributo não corta a tag', () => {
    expect(htmlToPlainText('<style>a{}</style><p title="a>b">oi</p><script>x()</script>')).toBe('oi');
  });
});

describe('htmlToPlainText', () => {
  it('parágrafos, listas e tabela', () => {
    expect(htmlToPlainText('<p>a</p><p>b<br>c</p><ul><li>x</li></ul><table><tr><td>1</td><td>2</td></tr></table>')).toBe('a\n\nb\nc\n\n• x\n\n1 | 2');
  });
});
