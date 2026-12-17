'use client';

import { useId, useState } from 'react';
import { ChevronDown, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { ChatStatus } from './api';
import { dayLabel } from './hours-model';
import type { SquadChat } from './useSquadChat';

interface Props {
  squadId: string;
  status: ChatStatus;
  chat: SquadChat;
}

type Busy = 'save' | 'test' | 'remove' | null;
type Feedback = { tone: 'ok' | 'error'; text: string } | null;

/**
 * Liga um espaço do Google Chat à squad: o aviso diário de horas e o aviso de entregas que dependem de uma pessoa só
 * passam a chegar lá também (o sino continua). A URL do webhook é segredo: o campo não a mostra, ela não volta do
 * servidor depois de salva, e a tela só reconhece o espaço pelo final do id.
 */
export function ChatSettings({ squadId, status, chat }: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function run(kind: Exclude<Busy, null>, action: () => Promise<void>, okText: string) {
    setBusy(kind);
    setFeedback(null);
    try {
      await action();
      setFeedback({ tone: 'ok', text: okText });
    } catch (e) {
      setFeedback({ tone: 'error', text: e instanceof Error && e.message ? e.message : 'Não foi possível concluir agora.' });
    } finally {
      setBusy(null);
    }
  }

  const onSave = async () => {
    const value = url.trim();
    if (!value) {
      setFeedback({ tone: 'error', text: 'Cole a URL do webhook do Google Chat.' });
      return;
    }
    await run('save', async () => {
      await chat.save(squadId, value);
      setUrl('');
    }, status.configured ? 'Webhook trocado. Use "Enviar teste" para conferir o espaço.' : 'Webhook ligado. Use "Enviar teste" para conferir o espaço.');
  };

  const label = status.configured ? `Ligado${status.spaceHint ? ` · espaço …${status.spaceHint}` : ''}` : 'Desligado';

  return (
    <div className="border-t border-border px-5 py-3 text-[13px]">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 py-1 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-foreground">Avisos no Google Chat</span>
          <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', status.configured ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
          {label}
          </span>
          {status.lastError && <span className="whitespace-nowrap rounded-full border border-amber-500/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">último envio falhou</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.5} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 pb-2 pt-1">
          <p className="text-muted-foreground">
            O aviso diário de horas, o aviso de entregas que dependem de uma pessoa só e o aviso das discrepâncias da sprint (se a liderança ligar em Métricas) chegam também no Google Chat, além do sino.
          </p>
          <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
            Use um espaço só da liderança. Quem estiver no espaço vê as horas lançadas por todas as pessoas da squad e a chave e o título dos itens fora do normal.
          </p>

          {status.configured && (
            <p className="text-muted-foreground">
              {status.lastDigestDay ? `Último aviso de horas enviado: ${dayLabel(status.lastDigestDay)}.` : 'Nenhum aviso de horas enviado ainda.'}
            </p>
          )}
          {status.lastError && (
            <p role="alert" className="text-amber-900 dark:text-amber-200">
              O último envio ao Google Chat falhou: {status.lastError}
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${panelId}-url`} className="font-semibold text-foreground">
              {status.configured ? 'Trocar o webhook' : 'URL do webhook do Google Chat'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={`${panelId}-url`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://chat.googleapis.com/v1/spaces/…"
                className="min-h-11 min-w-[16rem] flex-1"
                disabled={busy !== null}
                aria-describedby={`${panelId}-help`}
              />
              <Button className="min-h-11" onClick={onSave} disabled={busy !== null}>
                {busy === 'save' ? 'Salvando…' : status.configured ? 'Trocar' : 'Ligar'}
              </Button>
            </div>
            <p id={`${panelId}-help`} className="text-muted-foreground">
              No Google Chat, abra o espaço, clique na seta ao lado do nome, escolha Apps e integrações, Adicionar webhooks e copie o link.
              A URL é um segredo: não a compartilhe nem a guarde em documentos.
            </p>
          </div>

          {status.configured && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                disabled={busy !== null}
                onClick={() => run('test', () => chat.test(squadId), 'Mensagem de teste enviada ao espaço.')}
              >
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
                      await run('remove', () => chat.remove(squadId), 'Webhook removido. Os avisos seguem no sino.');
                    }}
                  >
                    Sim, remover
                  </Button>
                  <Button variant="ghost" className="min-h-11" onClick={() => setConfirmRemove(false)}>
                    Cancelar
                  </Button>
                </span>
              )}
            </div>
          )}

          {/* O erro de um teste também vira "último envio falhou" acima: não repete o mesmo texto duas vezes. */}
          {feedback && !(feedback.tone === 'error' && feedback.text === status.lastError) && (
            <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={feedback.tone === 'error' ? 'text-amber-900 dark:text-amber-200' : 'text-foreground'}>
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
