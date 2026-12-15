/**
 * Quem vê o atalho "Importar outra squad do Jira": administrador, Agile Master e People Lead (em qualquer squad dela).
 * É só para mostrar ou esconder o atalho: o backend decide de verdade (`JiraProfieldsService.canImportTeam`) e a própria
 * prévia da importação avisa quando a pessoa não pode importar aquela equipe. Product Owner e demais papéis não importam.
 */

const IMPORTER_ROLES = ['agile master', 'scrum master', 'people lead'];

function normalize(value: string | null | undefined): string {
  return (value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

export function canImportSquads(args: { isAdmin: boolean; roleNames: ReadonlyArray<string | null | undefined> }): boolean {
  if (args.isAdmin) return true;
  return args.roleNames.some((r) => IMPORTER_ROLES.includes(normalize(r)));
}
