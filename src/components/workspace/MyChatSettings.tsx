'use client';

/**
 * "Meu Google Chat": cada pessoa liga um espaço do Google Chat só dela para receber também ali os seus avisos pessoais
 * (lembretes pessoais e discrepâncias da sprint). O sino continua. A URL do webhook é segredo: o campo não a mostra, ela não volta do
 * servidor depois de salva, e a tela só reconhece o espaço pelo final do id.
 */

import { useEffect, useId, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MyChatStatus } from '@/lib/notification-preferences';
import { cn } from '@/lib/utils';
import { myChatApi } from './notification-preferences-api';

type Busy = 'save' | 'test' | 'remove' | null;
type Feedback = { tone: 'ok' | 'error'; text: string } | null;

export function MyChatSettings() {
  const id = useId();
  const [status, setStatus] = useState<MyChatStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    let alive = true;
    myChatApi.status().then(
      (s) => { if (alive) { setStatus(s); setLoadError(null); } },
      (e: unknown) => { if (alive) setLoadError((e as Error)?.message || 'Não foi possível ler o seu Google Chat.'); },
    );
    return () => { alive = false; };
  }, [attempt]);

  async function run(kind: Exclude<Busy, null>, action: () => Promise<MyChatStatus | void>, okText: string) {
    setBusy(kind);
    setFeedback(null);
    try {
      const next = await action();
      if (next) setStatus(next);
      setFeedback({ tone: 'ok', text: okText });
    } catch (e) {
      setFeedback({ tone: 'error', text: e instanceof Error && e.message ? e.message : 'Não foi possível concluir agora.' });
      // Um teste que falha grava o motivo no servidor: relê para mostrar "último envio falhou".
      if (kind === 'test') setAttempt((n) => n + 1);
    } finally {
      setBusy(null);
    }
  }

  async function onSave() {
    const value = url.trim();
    if (!value) {
      setFeedback({ tone: 'error', text: 'Cole a URL do webhook do Google Chat.' });
      return;
    }
    await run('save', async () => {
      const next = await myChatApi.save(value);
      setUrl('');
      return next;
    }, status?.configured ? 'Webhook trocado. Use "Enviar teste" para conferir o espaço.' : 'Google Chat ligado. Use "Enviar teste" para conferir o espaço.');
  }

  const label = status?.configured ? `Ligado${status.spaceHint ? ` · espaço …${status.spaceHint}` : ''}` : 'Desligado';

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3 p-5')} aria-label="Meu Google Chat">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h3 className="text-base font-bold text-foreground">Meu Google Chat</h3>
        {status && (
          <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', status.configured ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
            {label}
          </span>
        )}
        {status?.lastError && (
          <span className="whitespace-nowrap rounded-full border border-amber-500/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">último envio falhou</span>
        )}
      </div>
      <p className="text-[13px] text-muted-foreground">
        Receba também no Google Chat os avisos que são só seus (lembretes pessoais, discrepâncias da sprint e o seu resumo do ano). O sino continua. Cada pessoa liga o seu espaço.
      </p>

      {loadError && !status ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{loadError}</p>
          <Button variant="outline" className="min-h-11" onClick={() => { setLoadError(null); setAttempt((n) => n + 1); }}>
            Tentar de novo
          </Button>
        </div>
      ) : !status ? (
        <p aria-busy="true" className="text-sm text-muted-foreground">Carregando o seu Google Chat…</p>
      ) : (
        <div className="flex flex-col gap-3 text-[13px]">
          <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
            Use um espaço só seu (crie um no Google Chat sem convidar ninguém). Quem estiver no espaço vê a chave e o título dos seus itens fora do normal.
          </p>
          {status.lastError && (
            <p role="alert" className="text-amber-900 dark:text-amber-200">O último envio ao Google Chat falhou: {status.lastError}</p>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-url`} className="font-semibold text-foreground">
              {status.configured ? 'Trocar o webhook' : 'URL do webhook do Google Chat'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={`${id}-url`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://chat.googleapis.com/v1/spaces/…"
                className="min-h-11 min-w-[16rem] flex-1"
                disabled={busy !== null}
                aria-describedby={`${id}-help`}
              />
              <Button className="min-h-11" onClick={onSave} disabled={busy !== null}>
                {busy === 'save' ? 'Salvando…' : status.configured ? 'Trocar' : 'Ligar'}
              </Button>
            </div>
            <p id={`${id}-help`} className="text-muted-foreground">
              No Google Chat, abra o espaço, clique na seta ao lado do nome, escolha Apps e integrações, Adicionar webhooks e copie o link.
              A URL é um segredo: não a compartilhe nem a guarde em documentos.
            </p>
          </div>

          {status.configured && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => run('test', () => myChatApi.test(), 'Mensagem de teste enviada ao espaço.')}>
                {busy === 'test' ? 'Enviando…' : 'Enviar teste'}
              </Button>
              {!confirmRemove ? (
                <Button variant="ghost" className="min-h-11" disabled={busy !== null} onClick={() => setConfirmRemove(true)}>
                  Remover
                </Button>
              ) : (
                <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar remoção do webhook">
                  <span className="text-foreground">Parar de avisar no Google Chat?</span>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={busy !== null}
                    onClick={async () => {
                      setConfirmRemove(false);
                      await run('remove', async () => { await myChatApi.remove(); return { configured: false, spaceHint: null, lastError: null, lastErrorAt: null }; }, 'Webhook removido. Os avisos seguem no sino.');
                    }}
                  >
                    Sim, remover
                  </Button>
                  <Button variant="ghost" className="min-h-11" onClick={() => setConfirmRemove(false)}>Cancelar</Button>
                </span>
              )}
            </div>
          )}

          {feedback && !(feedback.tone === 'error' && feedback.text === status.lastError) && (
            <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={feedback.tone === 'error' ? 'text-amber-900 dark:text-amber-200' : 'text-foreground'}>
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
