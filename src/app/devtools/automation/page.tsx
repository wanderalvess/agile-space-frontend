'use client';

import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DevToolPage } from '@/components/devtools/DevToolPage';
import { ToolPane } from '@/components/devtools/ToolPane';
import { SelectField } from '@/components/room-kit';
import { generateAutomation, type Framework, type Language, type SelectorStrategy, type TestStep } from './generate';

const INITIAL_STEPS: TestStep[] = [
  { action: 'visit', target: '/login' },
  { action: 'type', target: 'email-input', value: 'ana.silva@teste.com.br' },
  { action: 'type', target: 'password-input', value: 'Senha@123' },
  { action: 'click', target: 'submit-button' },
  { action: 'assert', target: '/dashboard', expected: 'URL deve conter /dashboard' },
];

export default function AutomationPage() {
  const [testTitle, setTestTitle] = useState('Fluxo de Autenticação do Usuário');
  const [selectorStrategy, setSelectorStrategy] = useState<SelectorStrategy>('data-testid');
  const [language, setLanguage] = useState<Language>('ts');
  const [baseUrl, setBaseUrl] = useState('https://app.exemplo.com.br');
  const [framework, setFramework] = useState<Framework>('cypress');
  const [steps, setSteps] = useState<TestStep[]>(INITIAL_STEPS);

  const addStep = () => setSteps(prev => [...prev, { action: 'click', target: 'new-element' }]);
  const removeStep = (index: number) => setSteps(prev => prev.filter((_, i) => i !== index));
  const updateStep = (index: number, field: keyof TestStep, value: string) =>
    setSteps(prev => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));

  const code = useMemo(
    () => generateAutomation({ framework, title: testTitle, language, selector: selectorStrategy, baseUrl, steps }),
    [framework, testTitle, language, selectorStrategy, baseUrl, steps],
  );

  return (
    <DevToolPage toolId="automation">
      <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4">
        {/* Editor de passos */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:col-span-5">
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
            <h2 className="text-xs font-bold text-muted-foreground">Cenário</h2>
            <Tabs value={language} onValueChange={v => setLanguage(v as Language)}>
              <TabsList className="h-7 rounded-lg p-0.5">
                <TabsTrigger value="ts" className="h-6 rounded-md px-2.5 text-xs font-bold">TypeScript</TabsTrigger>
                <TabsTrigger value="js" className="h-6 rounded-md px-2.5 text-xs font-bold">JavaScript</TabsTrigger>
              </TabsList>
            </Tabs>
          </header>

          <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-muted-foreground">Nome do teste / suíte</Label>
                <Input value={testTitle} onChange={e => setTestTitle(e.target.value)} className="h-9 rounded-lg text-xs font-bold" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-muted-foreground">Base URL da aplicação</Label>
                <Input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} className="h-9 rounded-lg font-code text-xs" />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-muted-foreground">Estratégia de seletor</Label>
              <SelectField
                value={selectorStrategy}
                onChange={v => setSelectorStrategy(v as SelectorStrategy)}
                aria-label="Estratégia de seletor"
                className="w-full"
                options={[
                  { value: 'data-testid', label: 'data-testid' },
                  { value: 'data-cy', label: 'data-cy' },
                  { value: 'id', label: 'ID (#id)' },
                  { value: 'role', label: 'getByRole' },
                ]}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground">Passos ({steps.length})</span>
                <Button size="sm" variant="ghost" onClick={addStep} className="h-7 gap-1 rounded-lg text-xs font-bold text-primary">
                  <Plus className="h-3.5 w-3.5" /> Adicionar passo
                </Button>
              </div>

              {steps.map((st, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-code text-xs font-bold text-muted-foreground">#{idx + 1}</span>
                      <SelectField
                        value={st.action}
                        onChange={v => updateStep(idx, 'action', v)}
                        aria-label={`Ação do passo ${idx + 1}`}
                        className="h-8 w-[220px]"
                        options={[
                          { value: 'visit', label: 'Navegar (goto)' },
                          { value: 'type', label: 'Preencher (type/fill)' },
                          { value: 'click', label: 'Clicar (click)' },
                          { value: 'assert', label: 'Asserção (URL)' },
                          { value: 'intercept', label: 'Mock de API (intercept)' },
                        ]}
                      />
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => removeStep(idx)} className="h-7 w-7 rounded-lg text-destructive hover:text-destructive" aria-label="Remover passo">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      placeholder={st.action === 'visit' ? '/rota' : 'Elemento / alvo'}
                      value={st.target}
                      onChange={e => updateStep(idx, 'target', e.target.value)}
                      className="h-9 rounded-lg font-code text-xs"
                    />
                    {(st.action === 'type' || st.action === 'intercept') && (
                      <Input
                        placeholder="Valor / texto…"
                        value={st.value || ''}
                        onChange={e => updateStep(idx, 'value', e.target.value)}
                        className="h-9 rounded-lg text-xs font-medium"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Código gerado */}
        <ToolPane
          className="lg:col-span-7"
          title={`Código gerado (${language.toUpperCase()})`}
          value={code}
          readOnly
          downloadName={`${framework}.${language === 'ts' ? 'ts' : 'js'}`}
          toolbar={
            <Tabs value={framework} onValueChange={v => setFramework(v as Framework)}>
              <TabsList className="h-7 rounded-lg p-0.5">
                <TabsTrigger value="cypress" className="h-6 rounded-md px-2.5 text-xs font-bold">Cypress</TabsTrigger>
                <TabsTrigger value="playwright" className="h-6 rounded-md px-2.5 text-xs font-bold">Playwright</TabsTrigger>
              </TabsList>
            </Tabs>
          }
        />
      </div>
    </DevToolPage>
  );
}
