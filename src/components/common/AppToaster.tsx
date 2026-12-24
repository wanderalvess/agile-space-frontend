'use client';

import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';
import { useBelowBreakpoint } from '@/components/room-kit/useBelowBreakpoint';

/** Dentro de uma sala ao vivo (`/room/abc`, não a lista `/room`). */
const ROOM_PATH = /^\/(room|retro|showcase|brainstorming|health-check)\/[^/]+/;

export function isRoomPath(pathname: string | null): boolean {
  return !!pathname && ROOM_PATH.test(pathname);
}

/**
 * Avisos rápidos do app. No celular, dentro de uma sala, eles descem do topo: embaixo cobriam as cartas do voto e
 * os botões de decidir.
 */
export function AppToaster() {
  const phone = useBelowBreakpoint(640);
  const top = isRoomPath(usePathname()) && phone;
  return (
    <Toaster
      position={top ? 'top-center' : 'bottom-right'}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 8px)', bottom: 'calc(var(--barra-inferior) + 16px)' }}
      richColors
      closeButton
      theme="system"
    />
  );
}
