import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { requireClientes } from "@/lib/auth/session";
import { getAlertaConfig, listClientes } from "@/services/clientes";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/states";
import { NovoCliente } from "@/components/clientes/cliente-form";
import { ListaClientes } from "@/components/clientes/lista-clientes";
import { hojeBR } from "@/lib/clientes/prazos";

export const metadata = { title: "Clientes" };

export default async function ClientesPage() {
  const profile = await requireClientes();
  let dados: [Awaited<ReturnType<typeof listClientes>>, Awaited<ReturnType<typeof getAlertaConfig>>];
  try {
    dados = await Promise.all([listClientes(), getAlertaConfig(profile.id)]);
  } catch {
    return (
      <>
        <PageHeader title="Clientes" />
        <ErrorState
          title="Falta atualizar o banco de dados"
          description="Rode o arquivo supabase/migrations/0021_clientes_orcamentos.sql no SQL Editor do Supabase e recarregue esta página."
        />
      </>
    );
  }
  const [clientes, cfg] = dados;
  return (
    <>
      <PageHeader
        title="Clientes"
        description="Cadastro, fotos e histórico de orçamentos aprovados de cada cliente."
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <Link href="/prazos">
                <CalendarClock className="h-5 w-5" aria-hidden /> Painel de prazos
              </Link>
            </Button>
            <NovoCliente />
          </>
        }
      />
      <ListaClientes clientes={clientes} hoje={hojeBR()} cfg={cfg} />
    </>
  );
}
