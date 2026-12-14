'use client';

/**
 * O token do Jira só se edita no Perfil. As demais telas mostram se ele está salvo e levam até lá,
 * em vez de ter cada uma o seu campo (eram quatro, todas gravando a mesma credencial).
 */

import { CheckCircle2, UserRound, XCircle } from 'lucide-react';
import { ModalButton } from '@/components/room-kit';
import { useUserContext } from '@/context/UserContext';

export interface JiraTokenInProfileProps {
  /** Há token salvo na conta (vem de `useJiraSettings`). */
  hasToken: boolean;
  /** Chamado antes de abrir o Perfil, para quem está dentro de um modal fechá-lo. */
  onBeforeOpen?: () => void;
}

export function JiraTokenInProfile({ hasToken, onBeforeOpen }: JiraTokenInProfileProps) {
  const { setIsEditProfileOpen } = useUserContext();

  return (
    <div className="space-y-1.5" data-testid="jira-token-in-profile">
      <div className="flex items-center justify-between gap-3">
        <span className="block text-sm font-semibold">Token de acesso pessoal</span>
        {hasToken ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" /> Salvo no seu perfil
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
            <XCircle className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" /> Falta informar
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {hasToken ? 'O token fica guardado no seu perfil. Para trocar ou remover, abra o perfil.' : 'O token é informado uma vez só, no seu perfil, e vale para todas as telas.'}
      </p>
      <ModalButton
        onClick={() => {
          onBeforeOpen?.();
          setIsEditProfileOpen(true);
        }}
        className="h-9 gap-1.5 px-3 text-[13px]"
      >
        <UserRound className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        {hasToken ? 'Trocar no meu perfil' : 'Informar no meu perfil'}
      </ModalButton>
    </div>
  );
}
