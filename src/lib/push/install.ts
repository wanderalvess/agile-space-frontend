/** Pedido de instalação do navegador (Chrome e Edge). O evento chega uma vez, cedo; fica guardado até a pessoa querer. */

import { useSyncExternalStore } from 'react';
import { abertoComoApp } from './platform';

interface PedidoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pedido: PedidoInstalar | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

/** Chamado uma vez pelo PushHost. Devolve como parar. */
export function ouvirInstalacao(): () => void {
  const guardar = (e: Event) => { e.preventDefault(); pedido = e as PedidoInstalar; avisar(); };
  const instalado = () => { pedido = null; avisar(); };
  window.addEventListener('beforeinstallprompt', guardar);
  window.addEventListener('appinstalled', instalado);
  return () => {
    window.removeEventListener('beforeinstallprompt', guardar);
    window.removeEventListener('appinstalled', instalado);
  };
}

const assinarMudanca = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** O navegador deixa instalar com um toque. */
export function usePodeInstalar(): boolean {
  return useSyncExternalStore(assinarMudanca, () => pedido !== null, () => false);
}

const semMudanca = () => () => {};
export function useAbertoComoApp(): boolean {
  return useSyncExternalStore(semMudanca, abertoComoApp, () => false);
}

export async function instalar(): Promise<boolean> {
  const p = pedido;
  if (!p) return false;
  pedido = null;
  avisar();
  await p.prompt();
  return (await p.userChoice).outcome === 'accepted';
}
