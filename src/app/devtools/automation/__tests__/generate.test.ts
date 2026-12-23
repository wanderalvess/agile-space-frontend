import { describe, expect, it } from 'vitest';
import { generateAutomation, type AutomationConfig, type SelectorStrategy } from '../generate';

const base: AutomationConfig = {
  framework: 'cypress', title: "Login d'água", language: 'ts', selector: 'data-testid', baseUrl: 'https://a.com/',
  steps: [
    { action: 'visit', target: '/login' },
    { action: 'type', target: 'nome', value: "D'Ávila {x}" },
    { action: 'type', target: 'vazio', value: '' },
    { action: 'click', target: 'ok' },
    { action: 'assert', target: '/painel?x=1' },
    { action: 'intercept', target: '/api/x', value: '{"a":1}' },
  ],
};
const compiles = (code: string) => new Function(`return async () => {${code.replace(/^import .*$/gm, '')}\n}`);

describe('gerador de automação', () => {
  it.each(['cypress', 'playwright'] as const)('%s: aspas e textos difíceis geram código válido em todo seletor', (framework) => {
    for (const selector of ['data-cy', 'data-testid', 'id', 'role'] as SelectorStrategy[]) {
      expect(() => compiles(generateAutomation({ ...base, framework, selector }))).not.toThrow();
    }
  });
  it('cypress: rota vai com o endereço base, texto vazio não chama type e role usa a testing-library', () => {
    const code = generateAutomation(base);
    expect(code).toContain("cy.visit('https://a.com/login');");
    expect(code).toContain(`cy.get('[data-testid="vazio"]').clear();`);
    expect(code).toContain('parseSpecialCharSequences: false');
    expect(generateAutomation({ ...base, selector: 'role' })).toContain("cy.findByRole('button', { name: 'ok' }).click();");
  });
  it('playwright: endereço completo não ganha o base na frente e a URL conferida é literal', () => {
    const code = generateAutomation({ ...base, framework: 'playwright', steps: [{ action: 'visit', target: 'https://b.com/x' }, { action: 'assert', target: '/a?b' }] });
    expect(code).toContain("page.goto('https://b.com/x')");
    expect(code).toContain("new RegExp('/a\\\\?b')");
  });
});
