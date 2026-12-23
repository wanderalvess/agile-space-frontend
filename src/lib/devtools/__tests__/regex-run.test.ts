import { afterEach, describe, expect, it, vi } from 'vitest';
import { REGEX_TIMEOUT_MS, REGEX_TIMEOUT_TEXT, runRegex, runRegexAsync, type RegexOutcome } from '../regex-run';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Regex Lab fora da aba', () => {
  it('acha tudo com g, só o primeiro sem g, e não entra em laço com resultado vazio', () => {
    expect(runRegex('a(b)?', 'g', 'ab a', 10).matches.map((m) => m.content)).toEqual(['ab', 'a']);
    expect(runRegex('a', '', 'aaa', 10).matches).toHaveLength(1);
    expect(runRegex('x*', 'g', 'abc', 10).matches).toHaveLength(4);
    expect(runRegex('(', 'g', 'abc', 10).error).toBeTruthy();
  });

  it('expressão que não termina é encerrada com aviso', () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    vi.stubGlobal('Worker', class { postMessage() {} terminate = terminate; });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
    let out: RegexOutcome | undefined;
    runRegexAsync('(a+)+$', 'g', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!', (r) => { out = r; });
    vi.advanceTimersByTime(REGEX_TIMEOUT_MS);
    expect(out?.error).toBe(REGEX_TIMEOUT_TEXT);
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
