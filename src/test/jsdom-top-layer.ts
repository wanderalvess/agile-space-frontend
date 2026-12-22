/**
 * O jsdom não tem camada superior: nada nele fica `:modal`, `:fullscreen` ou `:popover-open`. Perguntar isso (os menus
 * do Radix perguntam, via floating-ui) faz a nwsapi 2.2.27 chamar a si mesma até estourar a pilha, e o teste leva de
 * segundos a minutos ou trava. Aqui a resposta é direta. Pode sair quando a nwsapi corrigir a recursão.
 */
if (typeof Element !== 'undefined') {
  const original = Element.prototype.matches;
  Element.prototype.matches = function matches(selector: string) {
    return /^:(modal|fullscreen|popover-open)$/.test(selector) ? false : original.call(this, selector);
  };
}

export {};
