/** Contagem com a palavra no número certo: `plural(1, 'documento')` = "1 documento", `plural(3, 'dia útil', 'dias úteis')` = "3 dias úteis". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
