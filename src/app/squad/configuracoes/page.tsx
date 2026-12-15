import { redirect } from 'next/navigation';

/** A primeira seção de Configurações é o Jira: o endereço-base leva para ela. */
export default function SquadConfiguracoesPage() {
  redirect('/squad/configuracoes/jira');
}
