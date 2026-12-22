/**
 * Código de uma sessão a partir do que a pessoa digitou ou colou no "Entrar com o código ou link".
 * Aceita o código puro ("ABC123") ou o endereço da sala ("https://…/room/ABC123?x=1"); devolve o último pedaço
 * do caminho. Código curto sai em maiúsculas e UUID em minúsculas. Texto vazio, ou endereço sem caminho, devolve "".
 */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** O id das salas é um UUID em minúsculas, e o servidor diferencia; só o código curto é em maiúsculas. */
const normalizeCode = (code: string) => (UUID.test(code) ? code.toLowerCase() : code.toUpperCase());

export function joinCodeFromInput(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  if (!text.includes('/')) return normalizeCode(text);
  let path = text;
  try {
    path = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`).pathname;
  } catch {
    path = text.replace(/[?#].*$/, '');
  }
  const last = path.split('/').filter(Boolean).pop() ?? '';
  return normalizeCode(last.trim());
}
