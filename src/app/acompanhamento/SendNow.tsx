'use client';

import { useCallback, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SendNowResult } from './api';
import { dayLabel } from './hours-model';

type Phase = 'idle' | 'confirm' | 'sending';
type Feedback = { tone: 'ok' | 'error'; text: string } | null;

export interface SendNowState {
  phase: Phase;
  feedback: Feedback;
  ask: () => void;
  cancel: () => void;
  run: () => Promise<void>;
}

function chatText(chat: SendNowResult['chat']): string {
  if (chat === 'SENT') return 'Enviado também ao Google Chat da squad.';
  if (chat === 'FAILED') return 'O Google Chat não recebeu: veja o motivo em "Avisos no Google Chat".';
  return 'O Google Chat da squad não está ligado, então só o seu sino recebeu.';
}

/**
 * "Enviar status agora": a liderança pede o status de novo no meio do dia, por exemplo depois de alguém ajustar as horas.
 * Relê o Jira e reenvia ao sino de quem pediu e ao Google Chat da squad. Como posta num espaço compartilhado, pede uma
 * confirmação antes. O estado fica num hook porque o botão mora no cabeçalho da squad e a confirmação e o resultado
 * numa faixa abaixo dele.
 */
export function useSendNow(send: () => Promise<SendNowResult>, onSent: () => void): SendNowState {
  const [phase, setPhase] = useState<Phase>('idle');
  const [feedback, setFeedback] = useState<Feedback>(null);

  const ask = useCallback(() => {
    setFeedback(null);
    setPhase('confirm');
  }, []);
  const cancel = useCallback(() => setPhase('idle'), []);
  const run = useCallback(async () => {
    setPhase('sending');
    setFeedback(null);
    try {
      const r = await send();
      setFeedback({ tone: 'ok', text: `Status de ${dayLabel(r.day)} enviado às ${r.at}, com ${r.people} ${r.people === 1 ? 'pessoa' : 'pessoas'}. ${chatText(r.chat)}` });
      onSent();
    } catch (e) {
      setFeedback({ tone: 'error', text: e instanceof Error && e.message ? e.message : 'Não foi possível enviar o status agora.' });
    } finally {
      setPhase('idle');
    }
  }, [send, onSent]);

  return { phase, feedback, ask, cancel, run };
}

export function SendNowButton({ state }: { state: SendNowState }) {
  const sending = state.phase === 'sending';
  return (
    <Button variant="outline" className="min-h-11 w-full sm:w-auto" onClick={state.ask} disabled={state.phase !== 'idle'}>
      <Send className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      {sending ? 'Enviando…' : 'Enviar status agora'}
    </Button>
  );
}

/** Confirmação e resultado, em uma faixa abaixo do cabeçalho da squad. Não ocupa lugar quando não há nada a dizer. */
export function SendNowBand({ state, squadName, chatOn }: { state: SendNowState; squadName: string; chatOn: boolean }) {
  if (state.phase !== 'confirm' && !state.feedback) return null;
  return (
    <div className="flex flex-col gap-2 border-b border-border bg-muted/40 px-5 py-3 text-[13px]">
      {state.phase === 'confirm' && (
        <div role="group" aria-label={`Confirmar o envio do status de ${squadName}`} className="flex flex-col gap-2">
          <p className="text-foreground">
            Reler o Jira e reenviar agora as horas do último dia útil de {squadName}? Vai para o seu sino{chatOn ? ' e para o Google Chat da squad' : ''}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" onClick={state.run}>
              Enviar agora
            </Button>
            <Button variant="ghost" className="min-h-11" onClick={state.cancel}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {state.phase !== 'confirm' && state.feedback && (
        <p role={state.feedback.tone === 'error' ? 'alert' : 'status'} className={state.feedback.tone === 'error' ? 'text-amber-900 dark:text-amber-200' : 'text-foreground'}>
          {state.feedback.text}
        </p>
      )}
    </div>
  );
}
