import { useEffect, useRef } from 'react';

/**
 * Fileira de abas que rola para o lado: deixa a aba ativa à vista (no centro) quando a tela abre ou a aba muda.
 * Mexe só na rolagem da própria fileira, nunca na da página.
 */
export function useAbaAtivaVisivel<T extends HTMLElement>(ativa: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const fila = ref.current;
    if (!fila || fila.scrollWidth <= fila.clientWidth) return;
    const aba = fila.querySelector<HTMLElement>('[aria-current="page"],[aria-selected="true"]');
    if (!aba) return;
    const f = fila.getBoundingClientRect();
    const a = aba.getBoundingClientRect();
    fila.scrollLeft += a.left - f.left - (f.width - a.width) / 2;
  }, [ativa]);
  return ref;
}
