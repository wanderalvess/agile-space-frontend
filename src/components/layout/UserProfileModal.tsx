'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, X } from 'lucide-react';
import { Dialog, DialogOverlay, DialogPortal } from '@/components/ui/dialog';
import { MODAL_OVERLAY, MODAL_SURFACE, FOCUS_RING } from '@/components/room-kit';
import { useUserContext } from '@/context/UserContext';
import { cn } from '@/lib/utils';
import { NAME_EDITOR_ATTR } from '@/components/profile/EditableName';
import { ProfileSheet } from '@/components/profile/ProfileSheet';
import { VisitorPanel } from '@/components/profile/VisitorPanel';
import { useRestoreFocus } from '@/components/profile/useRestoreFocus';

/**
 * "Minha identidade" em janela: a ficha única (ProfileSheet), a mesma de Meu espaço › Conta › Perfil. Cada linha abre ali
 * mesmo (uma por vez) e tudo salva na hora, sem abas nem botões Salvar/Cancelar. Quem abre por um motivo (ex.: falta o
 * token do Jira, `useOpenProfile('jira')`) já encontra a linha certa aberta.
 */
export function UserProfileModal() {
  const { userProfile, isEditProfileOpen, setIsEditProfileOpen, isIdentityRequested, setIsIdentityRequested, isPublicExploration } = useUserContext();

  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  const isOpen = isEditProfileOpen || (isIdentityRequested && !isPublicExploration);
  // Sem sessão não há perfil para editar: o caminho é entrar.
  const isVisitor = !userProfile || userProfile.isGuest;

  const restoreFocus = useRestoreFocus(isOpen);

  const closeModal = () => {
    setBusy(false);
    setIsEditProfileOpen(false);
    setIsIdentityRequested(false);
  };

  const goLogin = () => {
    closeModal();
    const here = typeof window !== 'undefined' ? `${pathname}${window.location.search}` : pathname;
    router.push(`/login?returnUrl=${encodeURIComponent(here)}`);
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Operações em andamento (foto, nome, sincronização do Jira) seguram o fechamento da janela.
        if (!open && !busy) closeModal();
      }}
    >
      <DialogPortal>
        <DialogOverlay className={MODAL_OVERLAY} />
        <DialogPrimitive.Content
          className={cn(
            MODAL_SURFACE,
            'sm:max-h-[min(92vh,760px)] sm:max-w-[560px]',
            'max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-screen max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0',
          )}
          onOpenAutoFocus={(e) => {
            // Foco na própria janela (não no primeiro botão): o anel só aparece quando a pessoa usa Tab.
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          onCloseAutoFocus={restoreFocus}
          // Esc dentro do campo do nome só cancela a edição.
          onEscapeKeyDown={(e) => {
            if (e.target instanceof Element && e.target.closest(`[${NAME_EDITOR_ATTR}]`)) e.preventDefault();
          }}
        >
          <header className="flex h-14 shrink-0 items-center pl-6 pr-2 max-sm:pl-4">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-sm font-semibold text-muted-foreground">Minha identidade</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Seu nome, foto, cargo, squads, Jira, senha e aparência.</DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label="Fechar"
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-fast hover:bg-accent hover:text-accent-foreground',
                FOCUS_RING,
              )}
            >
              <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
            </DialogPrimitive.Close>
          </header>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            {isVisitor ? <VisitorPanel onLogin={goLogin} /> : <ProfileSheet onNavigate={closeModal} onBusyChange={setBusy} />}
          </div>

          {!isVisitor && (
            <footer role="status" className="flex h-14 shrink-0 items-center gap-2 border-t border-border px-6 text-[13px] text-muted-foreground max-sm:px-4">
              <Check aria-hidden="true" className="h-4 w-4 text-emerald-700 dark:text-emerald-400" strokeWidth={1.5} />
              As alterações são salvas na hora.
            </footer>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
