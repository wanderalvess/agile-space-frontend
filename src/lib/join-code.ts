/**
 * Código de uma sessão a partir do que a pessoa digitou ou colou no "Entrar com o código ou link".
 * Aceita o código puro ("ABC123") ou o endereço da sala ("https://…/room/ABC123?x=1"); devolve o último pedaço
 * do caminho, em maiúsculas. Texto vazio, ou endereço sem caminho, devolve "".
 */
export function joinCodeFromInput(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  if (!text.includes('/')) return text.toUpperCase();
  let path = text;
  try {
    path = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`).pathname;
  } catch {
    path = text.replace(/[?#].*$/, '');
  }
  const last = path.split('/').filter(Boolean).pop() ?? '';
  return last.trim().toUpperCase();
}
