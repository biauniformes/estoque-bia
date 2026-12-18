import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireClientes } from "@/lib/auth/session";
import { getAlertaConfig } from "@/services/clientes";
import { PageHeader } from "@/components/shared/page-header";
import { AlertasForm } from "@/components/clientes/alertas-form";

export const metadata = { title: "Avisos de prazo" };

export default async function AlertasPage() {
  const profile = await requireClientes();
  const cfg = await getAlertaConfig(profile.id);
  return (
    <>
      <Link href="/prazos" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Prazos de entrega
      </Link>
      <PageHeader title="Avisos de prazo" description="Cada pessoa escolhe como quer ser avisada. Vale só para o seu usuário." />
      <AlertasForm inicial={cfg} />
    </>
  );
}
