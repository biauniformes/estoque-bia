import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireClientes } from "@/lib/auth/session";
import { getAlertaConfig, getCliente, listFotos, listOrcamentosCliente } from "@/services/clientes";
import { PageHeader } from "@/components/shared/page-header";
import { DadosCliente } from "@/components/clientes/dados-cliente";
import { OrcamentoUpload } from "@/components/clientes/orcamento-upload";
import { OrcamentosHistorico } from "@/components/clientes/orcamentos-historico";
import { FotosPanel } from "@/components/clientes/fotos-panel";
import { cn, first, isUuid } from "@/lib/utils";
import { formatCnpj, hojeBR, statusAtivo } from "@/lib/clientes/prazos";

export const metadata = { title: "Cliente" };

const ABAS = [
  { value: "orcamentos", label: "Orçamentos" },
  { value: "fotos", label: "Fotos" },
  { value: "dados", label: "Dados" },
] as const;

export default async function ClientePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireClientes();
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const cliente = await getCliente(id);
  if (!cliente) notFound();
  const aba = ABAS.some((a) => a.value === first(sp.aba)) ? first(sp.aba) : "orcamentos";
  const busca = first(sp.q).trim();

  const [todos, filtrados, fotos, cfg] = await Promise.all([
    listOrcamentosCliente(id),
    busca ? listOrcamentosCliente(id, busca) : Promise.resolve(null),
    listFotos(id),
    getAlertaConfig(profile.id),
  ]);
  const emAberto = todos.filter((o) => statusAtivo(o.status)).length;
  const contagem: Record<string, number> = { orcamentos: todos.length, fotos: fotos.length };

  return (
    <>
      <Link href="/clientes" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Clientes
      </Link>
      <PageHeader
        title={cliente.razao_social}
        description={[cliente.cnpj ? `CNPJ ${formatCnpj(cliente.cnpj)}` : null, emAberto ? `${emAberto} pedido(s) em aberto` : null].filter(Boolean).join(" · ") || undefined}
        actions={<OrcamentoUpload clienteId={cliente.id} clienteCnpj={cliente.cnpj} />}
      />

      <nav aria-label="Abas do cliente" className="mb-5 flex gap-2 border-b-2 border-slate-200">
        {ABAS.map((a) => (
          <Link
            key={a.value}
            href={`/clientes/${id}?aba=${a.value}`}
            aria-current={aba === a.value ? "page" : undefined}
            className={cn(
              "-mb-0.5 border-b-4 px-4 py-3 text-base font-bold",
              aba === a.value ? "border-brand text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {a.label}
            {contagem[a.value] !== undefined && <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{contagem[a.value]}</span>}
          </Link>
        ))}
      </nav>

      {aba === "orcamentos" && <OrcamentosHistorico orcamentos={filtrados ?? todos} todos={todos} busca={busca} hoje={hojeBR()} cfg={cfg} />}
      {aba === "fotos" && <FotosPanel clienteId={id} fotos={fotos} />}
      {aba === "dados" && <DadosCliente cliente={cliente} totalOrcamentos={todos.length} totalFotos={fotos.length} />}
    </>
  );
}
