import { redirect } from "next/navigation";

// O painel de cada papel agora é uma aba do painel único em Squad Hub > Painéis. Esta rota fica como atalho.
export default function MemberDashboardLegacyRedirect() {
  redirect("/squad/metricas?view=paineis&papel=member");
}
