/**
 * Avisos no aparelho do lado do navegador. O registro local diz de quem são os avisos deste navegador e qual é o
 * aparelho no servidor; quem manda é o servidor (removido da lista em outro lugar = desligado aqui também).
 */

import { plataformaAtual } from './platform';
import { pushApi, type Aparelho } from './push-api';

const CHAVE = 'agileSpace_push_aparelho';

export interface RegistroLocal {
  userId: string;
  id: string;
  endpoint: string;
  /** A sessão caiu com os avisos ligados: ao entrar de novo, a mesma pessoa volta a receber sem precisar religar. */
  religar?: boolean;
}

export function lerRegistro(): RegistroLocal | null {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    return r && typeof r.userId === 'string' && typeof r.id === 'string' ? r : null;
  } catch {
    return null;
  }
}

function gravarRegistro(r: RegistroLocal | null) {
  try {
    if (r) localStorage.setItem(CHAVE, JSON.stringify(r));
    else localStorage.removeItem(CHAVE);
  } catch { /* sem armazenamento: só perde o religar automático */ }
}

export type Suporte = 'ok' | 'instalar-primeiro' | 'sem-suporte' | 'bloqueado';

export function suporte(): Suporte {
  const tem = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  // No iPhone o recurso só existe com o portal instalado na tela de início.
  if (!tem) return plataformaAtual().sistema === 'iphone' ? 'instalar-primeiro' : 'sem-suporte';
  return Notification.permission === 'denied' ? 'bloqueado' : 'ok';
}

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

export async function registrarServico(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
}

async function assinar(chavePublica: string): Promise<PushSubscription> {
  const reg = await registrarServico();
  const opcoes = { userVisibleOnly: true, applicationServerKey: bytes(chavePublica) };
  try {
    return await reg.pushManager.subscribe(opcoes);
  } catch (e) {
    // Assinatura antiga feita com outra chave do servidor: refaz.
    const antiga = await reg.pushManager.getSubscription();
    if (!antiga) throw e;
    await antiga.unsubscribe();
    return reg.pushManager.subscribe(opcoes);
  }
}

async function assinarEGravar(userId: string, chavePublica: string): Promise<Aparelho> {
  const sub = await assinar(chavePublica);
  const aparelho = await pushApi.ligar(sub.toJSON(), plataformaAtual().nome);
  gravarRegistro({ userId, id: aparelho.id, endpoint: sub.endpoint });
  return aparelho;
}

/** Chamar direto do clique: o navegador só mostra o pedido de permissão em resposta a um toque. */
export async function ligarNesteAparelho(userId: string, chavePublica: string): Promise<Aparelho> {
  const permissao = await Notification.requestPermission();
  if (permissao === 'denied') throw new Error('O navegador bloqueou os avisos deste site. Libere nas permissões do site e tente de novo.');
  if (permissao !== 'granted') throw new Error('Você precisa permitir os avisos quando o navegador perguntar.');
  try {
    return await assinarEGravar(userId, chavePublica);
  } catch (e) {
    if (e instanceof DOMException) throw new Error('Este navegador não conseguiu ligar os avisos. Confira se eles não estão bloqueados no aparelho e tente de novo.');
    throw e;
  }
}

/**
 * O servidor já tirou este aparelho. A inscrição do navegador fica, sem uso: religar é na hora, e o
 * Google recusou inscrições refeitas quando o navegador fechou logo depois de cancelar a anterior.
 */
export function esquecerRegistro() {
  gravarRegistro(null);
}

/** Corta os avisos neste navegador sem depender do servidor: eram de outra conta, que ainda pode estar ligada lá. */
export async function cortarNesteAparelho(): Promise<void> {
  gravarRegistro(null);
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager?.getSubscription();
  await sub?.unsubscribe();
}

/** A sessão acabou (saída, senha trocada ou token vencido). */
export function marcarSaida() {
  const r = lerRegistro();
  if (r && !r.religar) gravarRegistro({ ...r, religar: true });
}

/** Ao abrir com sessão: religa depois de uma saída, acompanha troca de endereço e não deixa avisos de outra conta aqui. */
export async function conferirAoEntrar(userId: string): Promise<void> {
  const r = lerRegistro();
  if (!r) return;
  if (r.userId !== userId) return cortarNesteAparelho();
  if (suporte() !== 'ok' || Notification.permission !== 'granted') return;
  const reg = await registrarServico();
  const atual = await reg.pushManager.getSubscription();
  if (!r.religar && atual?.endpoint === r.endpoint) return;
  const s = await pushApi.situacao();
  if (!s.disponivel || !s.chavePublica) return;
  // Sem saída no meio, só religa se o aparelho ainda está na lista: a pessoa pode ter tirado este de outro lugar.
  if (!r.religar && !s.aparelhos.some((a) => a.id === r.id)) return esquecerRegistro();
  await assinarEGravar(userId, s.chavePublica);
  // Trocou de endereço: o antigo não entrega mais nada.
  if (!r.religar && lerRegistro()?.id !== r.id) await pushApi.desligar(r.id).catch(() => {});
}

/** Aviso do navegador com o portal aberto em segundo plano. No Chrome do Android só funciona pelo serviço. */
export async function mostrarAvisoLocal(titulo: string, corpo: string, tag: string): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if ('serviceWorker' in navigator) {
    try {
      const reg = await registrarServico();
      await reg.showNotification(titulo, { body: corpo, tag, icon: '/icons/icon-192.png', data: { url: window.location.href } });
      return;
    } catch { /* tenta do jeito antigo */ }
  }
  try {
    const n = new Notification(titulo, { body: corpo, tag });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* navegador sem aviso local */ }
}
