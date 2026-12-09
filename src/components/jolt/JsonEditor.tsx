'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, WrapText, type LucideIcon } from 'lucide-react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MONACO_THEME_NAME, monacoThemeFromTokens, readDocumentToken } from '@/lib/jolt-editor-theme';

/** Define (ou redefine) o tema do Monaco com os tokens do tema ativo do portal. */
function applyPortalTheme(monaco: Monaco) {
  const dark = document.documentElement.classList.contains('dark');
  try {
    monaco.editor.defineTheme(MONACO_THEME_NAME, monacoThemeFromTokens(readDocumentToken, dark));
    monaco.editor.setTheme(MONACO_THEME_NAME);
  } catch {
    monaco.editor.setTheme(dark ? 'vs-dark' : 'vs');
  }
}

/** Botão de texto do cabeçalho do painel (Colar, Formatar, Copiar...). */
export function PaneButton({ className, icon: Icon, children, ...props }: React.ComponentProps<typeof Button> & { icon?: LucideIcon }) {
  // Com ícone, o texto some em telas até 1535 px (continua para leitor de tela e como dica ao passar o mouse).
  const label = typeof children === 'string' ? children : undefined;
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      title={label}
      className={cn('h-7 rounded-lg px-2.5 text-[13px] font-semibold max-sm:h-11', Icon && 'gap-1.5 max-2xl:w-7 max-2xl:px-0 max-sm:w-11', className)}
      {...props}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />}
      {Icon ? <span className="max-2xl:sr-only">{children}</span> : children}
    </Button>
  );
}

export interface JsonEditorProps {
  title: string;
  subtitle?: string;
  /** Selo ao lado do título (ex.: tempo da execução). */
  titleExtra?: React.ReactNode;
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  /** Botões do cabeçalho (use PaneButton). */
  actions?: React.ReactNode;
  /** Faixa abaixo do editor: erro de sintaxe, "JSON válido"... */
  footer?: React.ReactNode;
  /** Cobre o editor (ainda não executou, executando, erro...). */
  overlay?: React.ReactNode;
  onMount?: OnMount;
  /** Ctrl+Enter e Ctrl+S com o cursor dentro do editor (o Monaco usaria Ctrl+Enter para quebrar linha). */
  onRun?: () => void;
  onSave?: () => void;
  className?: string;
  /** Altura do painel. */
  heightClassName?: string;
  /** Mostra o botão de ampliar (só em telas largas, onde os painéis dividem a linha). */
  onToggleExpand?: () => void;
  expanded?: boolean;
}

/**
 * Painel de JSON do Jolt: moldura (título, ações, rodapé) em volta do Monaco. O editor segue os tokens do tema,
 * usa fonte de 13 px e liga Ctrl+Enter / Ctrl+S como a página inteira.
 */
export function JsonEditor({
  title, subtitle, titleExtra, value, onChange, readOnly = false, actions, footer, overlay, onMount, onRun, onSave, className,
  heightClassName = 'h-[640px] max-h-[80vh]', onToggleExpand, expanded = false,
}: JsonEditorProps) {
  const [wrap, setWrap] = useState(true);
  const monacoRef = useRef<Monaco | null>(null);
  const runRef = useRef(onRun);
  const saveRef = useRef(onSave);
  useEffect(() => {
    runRef.current = onRun;
    saveRef.current = onSave;
  });

  // Trocar o tema do portal (claro/escuro/variante) muda as classes do <html>: o editor reaplica as cores.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      if (monacoRef.current) applyPortalTheme(monacoRef.current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => observer.disconnect();
  }, []);

  const handleMount = useCallback<OnMount>(
    (editor, monaco, ...rest) => {
      monacoRef.current = monaco;
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current?.());
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current?.());
      onMount?.(editor, monaco, ...rest);
    },
    [onMount],
  );

  return (
    <section
      aria-label={title}
      className={cn('flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm', heightClassName, className)}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <div className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[15px] font-bold leading-tight text-foreground">{title}</h2>
            {titleExtra}
          </span>
          {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {actions}
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-pressed={wrap}
            aria-label="Quebrar linhas longas"
            title={wrap ? 'Linhas longas quebram. Clique para rolar na horizontal.' : 'Linhas longas rolam na horizontal. Clique para quebrar.'}
            onClick={() => setWrap((v) => !v)}
            className={cn('h-7 w-7 rounded-lg px-0 max-sm:h-11 max-sm:w-11', wrap && 'bg-muted text-foreground')}
          >
            <WrapText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </Button>
          {onToggleExpand && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-pressed={expanded}
              aria-label={expanded ? `Voltar ${title} ao tamanho normal` : `Ampliar ${title}`}
              title={expanded ? 'Voltar ao tamanho normal' : 'Ampliar este painel'}
              onClick={onToggleExpand}
              className="h-7 w-7 rounded-lg px-0 max-xl:hidden"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            </Button>
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 bg-background">
        <Editor
          height="100%"
          language="json"
          theme={MONACO_THEME_NAME}
          value={value}
          onChange={(next) => onChange?.(next ?? '')}
          beforeMount={(monaco) => {
            monacoRef.current = monaco;
            applyPortalTheme(monaco);
          }}
          onMount={handleMount}
          loading={<span className="text-sm text-muted-foreground">Carregando o editor…</span>}
          options={{
            ariaLabel: title,
            minimap: { enabled: false },
            fontSize: 13,
            lineHeight: 20,
            fontFamily: 'var(--font-jetbrains-mono), ui-monospace, Menlo, Consolas, monospace',
            fontLigatures: false,
            tabSize: 2,
            wordWrap: wrap ? 'on' : 'off',
            automaticLayout: true,
            readOnly,
            scrollBeyondLastLine: false,
            lineNumbersMinChars: 3,
            padding: { top: 6, bottom: 6 },
            renderLineHighlight: readOnly ? 'none' : 'line',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
          }}
        />
        {overlay && <div className="absolute inset-0 z-10 flex flex-col bg-background">{overlay}</div>}
      </div>

      {footer}
    </section>
  );
}

/** Faixa de erro de sintaxe abaixo do editor (com o botão de corrigir quando há correção). */
export function SyntaxErrorStrip({ text, onFix }: { text: string; onFix?: () => void }) {
  return (
    <div
      role="alert"
      className="flex shrink-0 items-start gap-2.5 border-t border-red-500/40 bg-red-500/10 px-4 py-2.5 text-[13px] leading-snug text-red-800 dark:text-red-300"
    >
      <span className="flex-1">{text}</span>
      {onFix && (
        <PaneButton onClick={onFix} className="shrink-0">
          Corrigir
        </PaneButton>
      )}
    </div>
  );
}
