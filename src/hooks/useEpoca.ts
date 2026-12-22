'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { anoDaRetrospectiva, epocaDaData, type EpocaAtiva } from '@/lib/temporadas';

const CHAVE = 'enfeites-epoca';
const MUDOU = 'enfeites-epoca-mudou';
const UMA_HORA = 3_600_000;

/** Reavalia ao ligar/desligar (também em outra aba), ao voltar para a aba e de hora em hora: a virada pega aba aberta. */
function assinar(avisar: () => void) {
  const timer = setInterval(avisar, UMA_HORA);
  window.addEventListener(MUDOU, avisar);
  window.addEventListener('storage', avisar);
  document.addEventListener('visibilitychange', avisar);
  return () => {
    clearInterval(timer);
    window.removeEventListener(MUDOU, avisar);
    window.removeEventListener('storage', avisar);
    document.removeEventListener('visibilitychange', avisar);
  };
}

const ligados = () => {
  try { return localStorage.getItem(CHAVE) !== 'off'; } catch { return true; }
};
const foto = () => {
  const e = ligados() ? epocaDaData(new Date()) : null;
  return e ? `${e.id}|${e.frase}` : '';
};

/** Época em vigor, ou null. No servidor é sempre null: o enfeite entra depois da hidratação, sem divergir do HTML. */
export function useEpoca(): EpocaAtiva | null {
  const valor = useSyncExternalStore(assinar, foto, () => '');
  return useMemo(() => {
    if (!valor) return null;
    const [id, frase] = valor.split('|');
    return { id, frase } as EpocaAtiva;
  }, [valor]);
}

/** Ano da janela "Obrigado por …", ou null fora do período. */
export function useAnoDaRetrospectiva(): number | null {
  return useSyncExternalStore(assinar, () => anoDaRetrospectiva(new Date()), () => null);
}

/** Preferência da pessoa neste navegador, como a do tema de cor. */
export function useEnfeitesLigados(): [boolean, (ligar: boolean) => void] {
  const valor = useSyncExternalStore(assinar, ligados, () => true);
  return [valor, (ligar) => {
    try { localStorage.setItem(CHAVE, ligar ? 'on' : 'off'); } catch { /* navegador sem armazenamento */ }
    window.dispatchEvent(new Event(MUDOU));
  }];
}
