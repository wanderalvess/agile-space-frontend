/** Código de teste (Cypress e Playwright) a partir dos passos montados na tela. */
export type Action = 'visit' | 'type' | 'click' | 'assert' | 'intercept';
export type SelectorStrategy = 'data-cy' | 'data-testid' | 'id' | 'role';
export type Language = 'ts' | 'js';
export type Framework = 'cypress' | 'playwright';

export interface TestStep {
  action: Action;
  target: string;
  value?: string;
  expected?: string;
}

export interface AutomationConfig {
  framework: Framework;
  title: string;
  language: Language;
  selector: SelectorStrategy;
  baseUrl: string;
  steps: TestStep[];
}

/** Texto como string do código: aspas, barras e quebras de linha escapadas ("D'Ávila" não quebra o teste). */
const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')}'`;
const comment = (s: string) => s.replace(/\s+/g, ' ');
const isAbsolute = (url: string) => /^https?:\/\//i.test(url);

export function generateAutomation({ framework, title, language, selector, baseUrl, steps }: AutomationConfig): string {
  const css = (name: string) => {
    const attr = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    if (selector === 'data-cy') return `[data-cy="${attr}"]`;
    if (selector === 'data-testid') return `[data-testid="${attr}"]`;
    // Id que não serve depois do # (começa com número, tem ponto ou espaço) vai como atributo.
    return /^[A-Za-z_][\w-]*$/.test(name) ? `#${name}` : `[id="${attr}"]`;
  };
  const header = [`// Linguagem: ${language.toUpperCase()} | Estratégia de Seletor: ${selector}`, ''];

  if (framework === 'cypress') {
    // O Cypress não tem getByRole próprio: ele vem do pacote @testing-library/cypress.
    const target = (role: string, name: string) => (selector === 'role' ? `cy.findByRole(${q(role)}, { name: ${q(name)} })` : `cy.get(${q(css(name))})`);
    const line = (st: TestStep): string => {
      switch (st.action) {
        case 'visit': return `cy.visit(${q(isAbsolute(st.target) ? st.target : baseUrl.replace(/\/$/, '') + st.target)});`;
        // cy.type('') dá erro; e { abre um comando especial ({enter}), por isso o texto vai literal.
        case 'type': return `${target('textbox', st.target)}.clear()${st.value ? `.type(${q(st.value)}${st.value.includes('{') ? ', { parseSpecialCharSequences: false }' : ''})` : ''};`;
        case 'click': return `${target('button', st.target)}.click();`;
        case 'assert': return `cy.url().should('include', ${q(st.target)});`;
        case 'intercept': return `cy.intercept('POST', ${q(st.target)}, { statusCode: 200, body: ${st.value || '{}'} }).as('apiMock');`;
      }
    };
    return [
      `// Automação Cypress - ${comment(title)}`,
      ...header,
      ...(selector === 'role' ? ["import '@testing-library/cypress/add-commands';", ''] : []),
      `describe(${q(title)}, () => {`,
      '  beforeEach(() => {',
      `    cy.visit(${q(baseUrl)});`,
      '  });',
      '',
      "  it('deve executar o fluxo completo com sucesso', () => {",
      ...steps.map((st) => `    ${line(st)}`),
      '  });',
      '});',
    ].join('\n');
  }

  const target = (role: string, name: string) => (selector === 'role' ? `page.getByRole(${q(role)}, { name: ${q(name)} })` : `page.locator(${q(css(name))})`);
  const line = (st: TestStep): string => {
    switch (st.action) {
      case 'visit': return `await page.goto(${q(isAbsolute(st.target) ? st.target : baseUrl.replace(/\/$/, '') + st.target)});`;
      case 'type': return `await ${target('textbox', st.target)}.fill(${q(st.value || '')});`;
      case 'click': return `await ${target('button', st.target)}.click();`;
      // O alvo é texto, não expressão regular: ponto e interrogação da URL valem como são.
      case 'assert': return `await expect(page).toHaveURL(new RegExp(${q(st.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))}));`;
      case 'intercept': return `await page.route(${q(`**${st.target}*`)}, route => route.fulfill({ status: 200, body: JSON.stringify(${st.value || '{}'}) }));`;
    }
  };
  return [
    `// Automação Playwright - ${comment(title)}`,
    ...header,
    "import { test, expect } from '@playwright/test';",
    '',
    `test.describe(${q(title)}, () => {`,
    "  test('deve executar o fluxo completo com sucesso', async ({ page }) => {",
    ...steps.map((st) => `    ${line(st)}`),
    '  });',
    '});',
  ].join('\n');
}
