'use client';

import { useSyncExternalStore } from 'react';
import type { NewTicketPrefill } from './support-utils';
import packageInfo from '../../../package.json';

/**
 * "Abrir chamado" de qualquer tela: quem tem o botão chama `abrirChamado()`, e o `NovoChamadoHost` (no layout raiz)
 * mostra o formulário por cima, sem tirar a pessoa da página nem da sala.
 */
export interface PedidoDeChamado {
  id: number;
  prefill: NewTicketPrefill | null;
  tela: string;
}

let pronto = false;
let pedido: PedidoDeChamado | null = null;
let seq = 0;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const ouvir = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};

/** Tela atual para o chamado: título e caminho. Sem parâmetros da URL e sem o código do convite, que são de quem acessa. */
export function telaAtual(pathname: string, title: string): string {
  const path = pathname.replace(/^\/invite\/.+/, '/invite');
  const nome = title.replace(/\s*\|\s*Portal Tech V&D.*$/, '').replace(/^Portal Tech V&D.*$/, '').trim();
  return nome ? `${nome} (${path})` : path;
}

/** Junta ao relato a tela e a versão, se couberem no limite do servidor. */
export function comContexto(message: string, tela: string, max: number): string {
  const full = `${message}\n\nEnviado da tela: ${tela} · versão v${packageInfo.version}`;
  return full.length <= max ? full : message;
}

export function abrirChamado(prefill?: NewTicketPrefill | null) {
  pedido = { id: ++seq, prefill: prefill ?? null, tela: telaAtual(window.location.pathname, document.title) };
  avisar();
}

export function fecharChamado() {
  pedido = null;
  avisar();
}

/** Só o `NovoChamadoHost` chama: liga os botões quando há alguém logado. */
export function marcarPronto(v: boolean) {
  pronto = v;
  if (!v) pedido = null;
  avisar();
}

export const usePedidoDeChamado = () => useSyncExternalStore(ouvir, () => pedido, () => null);
/** `false` para visitante: chamado exige conta, então o botão não aparece. */
export const usePodeAbrirChamado = () => useSyncExternalStore(ouvir, () => pronto, () => false);

/** Avisa a tela de Suporte, se estiver aberta, para reler a lista. */
export const CHAMADO_CRIADO_EVENT = 'portal:chamado-criado';
