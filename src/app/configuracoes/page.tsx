import { redirect } from 'next/navigation';

/** As preferências da conta moram em Meu espaço › Conta (perfil, notificações, conexões e aparência): um lugar só. */
export default function ConfiguracoesPage() {
  redirect('/workspace?aba=conta');
}
