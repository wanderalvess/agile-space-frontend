/** Em que aparelho e navegador a pessoa está, para o passo a passo de instalação e o nome do aparelho na lista. */

export type Sistema = 'iphone' | 'android' | 'computador';

export interface Plataforma {
  sistema: Sistema;
  navegador: 'chrome' | 'edge' | 'firefox' | 'safari' | 'samsung' | 'outro';
  /** "Chrome no Android" */
  nome: string;
}

const NAVEGADORES = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', safari: 'Safari', samsung: 'Samsung Internet', outro: 'Navegador' } as const;

export function detectarPlataforma(ua: string, pontosDeToque = 0): Plataforma {
  // O iPad se apresenta como Mac; o que o denuncia é a tela de toque.
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && pontosDeToque > 1);
  const iphone = /iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  const navegador = /Edg(e|A|iOS)?\//.test(ua) ? 'edge'
    : /SamsungBrowser\//.test(ua) ? 'samsung'
      : /Firefox\/|FxiOS\//.test(ua) ? 'firefox'
        : /Chrome\/|CriOS\//.test(ua) ? 'chrome'
          : /Safari\//.test(ua) ? 'safari' : 'outro';
  const onde = iphone ? 'iPhone' : ipad ? 'iPad' : android ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'computador';
  return {
    sistema: iphone || ipad ? 'iphone' : android ? 'android' : 'computador',
    navegador,
    nome: `${NAVEGADORES[navegador]} no ${onde}`,
  };
}

export function plataformaAtual(): Plataforma {
  return detectarPlataforma(navigator.userAgent, navigator.maxTouchPoints);
}

/** O portal está aberto como aplicativo instalado (e não numa aba). */
export function abertoComoApp(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true;
}
