/**
 * "Esta linha da lista do Jira sou eu?" Vale o vínculo já feito, o e-mail ou a conta do Jira (que cobre o caso do
 * e-mail oculto). Nome nunca conta: é editável e homônimos existem.
 */
export interface ImportIdentity {
  id?: string | null;
  email?: string | null;
  jiraAccountId?: string | null;
}

export interface ImportRow {
  userId?: string | null;
  email?: string | null;
  jiraAccountId?: string | null;
}

const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();

export function isImportRowMe(me: ImportIdentity | null | undefined, row: ImportRow): boolean {
  if (!me) return false;
  if (me.id && row.userId === me.id) return true;
  if (norm(me.email) && norm(row.email) === norm(me.email)) return true;
  return !!norm(me.jiraAccountId) && norm(row.jiraAccountId) === norm(me.jiraAccountId);
}
