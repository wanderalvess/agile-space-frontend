/**
 * Execução da regex do Regex Lab fora da aba. Uma expressão ruim (ex.: `(a+)+$`) pode levar minutos e o JavaScript não
 * deixa interromper: na própria página ela congelava tudo. Num worker, quem passa do tempo é encerrado.
 */

export interface RegexMatch {
  index: number;
  content: string;
  groups: (string | undefined)[];
}

export interface RegexOutcome {
  matches: RegexMatch[];
  error: string | null;
}

export const REGEX_TIMEOUT_MS = 1500;
export const REGEX_TIMEOUT_TEXT = 'A expressão demorou demais e foi interrompida. Evite repetição dentro de repetição, como (a+)+.';
export const MAX_MATCHES = 1000;

/** Autossuficiente de propósito: o texto desta função é o código do worker. */
export function runRegex(pattern: string, flags: string, text: string, max: number): RegexOutcome {
  if (!pattern) return { matches: [], error: null };
  try {
    const regex = new RegExp(pattern, flags);
    const matches: RegexMatch[] = [];
    const global = flags.includes('g');
    let m = regex.exec(text);
    while (m !== null && matches.length < max) {
      matches.push({ index: m.index, content: m[0], groups: m.slice(1) });
      if (!global) break;
      // match vazio não avança lastIndex sozinho: evita laço infinito
      if (m.index === regex.lastIndex) regex.lastIndex++;
      m = regex.exec(text);
    }
    return { matches, error: null };
  } catch (e) {
    return { matches: [], error: e instanceof Error ? e.message : 'Expressão inválida' };
  }
}

/** Roda num worker e devolve a função que cancela. Sem worker no navegador, roda na própria página, como antes. */
export function runRegexAsync(pattern: string, flags: string, text: string, done: (r: RegexOutcome) => void): () => void {
  if (typeof Worker === 'undefined' || typeof URL.createObjectURL !== 'function') {
    done(runRegex(pattern, flags, text, MAX_MATCHES));
    return () => {};
  }
  const source = `const run = ${runRegex.toString()};\nonmessage = (e) => postMessage(run(...e.data));`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(url);
  };
  const finish = (r: RegexOutcome) => {
    if (!open) return;
    close();
    done(r);
  };
  const timer = setTimeout(() => finish({ matches: [], error: REGEX_TIMEOUT_TEXT }), REGEX_TIMEOUT_MS);
  worker.onmessage = (e: MessageEvent<RegexOutcome>) => finish(e.data);
  worker.onerror = () => finish({ matches: [], error: 'Não foi possível testar a expressão agora.' });
  worker.postMessage([pattern, flags, text, MAX_MATCHES]);
  return close;
}
