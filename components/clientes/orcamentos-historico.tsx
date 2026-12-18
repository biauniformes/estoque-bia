"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, FileText, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/states";
import { PrazoBadge } from "./prazo-badge";
import { atualizarOrcamentoAction, excluirOrcamentoAction, urlArquivoAction } from "@/app/actions/clientes";
import { cn, formatBRL } from "@/lib/utils";
import { STATUS_ORCAMENTO, diasEntre, formatDataBR, rotuloStatus, statusAtivo, type AlertaConfig, type Orcamento } from "@/lib/clientes/prazos";

function Resumo({ orcamentos }: { orcamentos: Orcamento[] }) {
  const validos = orcamentos.filter((o) => o.status !== "cancelado");
  const total = validos.reduce((s, o) => s + Number(o.valor_total ?? 0), 0);
  const comValor = validos.filter((o) => o.valor_total).length;
  const entregues = orcamentos.filter((o) => o.status === "entregue" && o.prazo_entrega && o.entregue_em);
  const noPrazo = entregues.filter((o) => o.entregue_em! <= o.prazo_entrega!).length;
  const datas = [...validos.map((o) => o.data_aprovacao)].sort();
  // intervalo médio entre pedidos (dias), a partir de 2 pedidos
  const intervalo = datas.length >= 2 ? Math.round(diasEntre(datas[0], datas[datas.length - 1]) / (datas.length - 1)) : null;
  const itens = [
    { rotulo: "Orçamentos aprovados", valor: String(validos.length) },
    { rotulo: "Total aprovado", valor: total ? formatBRL(total) : "—" },
    { rotulo: "Ticket médio", valor: comValor ? formatBRL(total / comValor) : "—" },
    { rotulo: "Entregas no prazo", valor: entregues.length ? `${Math.round((noPrazo / entregues.length) * 100)}% (${noPrazo}/${entregues.length})` : "—" },
    { rotulo: "Compra a cada", valor: intervalo ? `~${intervalo} dias` : "—" },
    { rotulo: "Último pedido", valor: datas.length ? formatDataBR(datas[datas.length - 1]) : "—" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {itens.map((i) => (
        <Card key={i.rotulo} className="p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{i.rotulo}</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums">{i.valor}</p>
        </Card>
      ))}
    </div>
  );
}

export function OrcamentosHistorico({
  orcamentos,
  todos,
  busca,
  hoje,
  cfg,
}: {
  orcamentos: Orcamento[];
  /** todos os orçamentos do cliente (para o resumo não mudar com a busca) */
  todos: Orcamento[];
  busca: string;
  hoje: string;
  cfg: AlertaConfig;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [termo, setTermo] = React.useState(busca);
  const [pending, start] = React.useTransition();

  const buscar = (e: React.FormEvent) => {
    e.preventDefault();
    const q = termo.trim();
    router.push(`${pathname}?aba=orcamentos${q ? `&q=${encodeURIComponent(q)}` : ""}`);
  };

  const abrir = (id: string) =>
    start(async () => {
      const r = await urlArquivoAction("orcamento", id);
      if (r.ok) window.open(r.data.url, "_blank", "noopener");
      else toast.error(r.error);
    });

  const mudar = (id: string, changes: Parameters<typeof atualizarOrcamentoAction>[1], msg: string) =>
    start(async () => {
      const r = await atualizarOrcamentoAction(id, changes);
      if (r.ok) {
        toast.success(msg);
        router.refresh();
      } else toast.error(r.error);
    });

  const excluir = (o: Orcamento) => {
    if (!window.confirm(`Excluir o orçamento ${o.numero ?? ""} e o PDF dele? Isso não pode ser desfeito.`)) return;
    start(async () => {
      const r = await excluirOrcamentoAction(o.id);
      if (r.ok) {
        toast.success("Orçamento excluído.");
        router.refresh();
      } else toast.error(r.error);
    });
  };

  return (
    <div className="space-y-4">
      <Resumo orcamentos={todos} />

      <form onSubmit={buscar} className="flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Procurar dentro dos orçamentos (ex.: polo, jaleco, 154)"
            aria-label="Procurar nos orçamentos"
            className="h-12 w-full rounded-xl border-2 border-slate-300 bg-white pl-11 pr-4 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200"
          />
        </div>
        <Button type="submit" variant="outline">
          Procurar
        </Button>
        {busca && (
          <Button type="button" variant="ghost" onClick={() => { setTermo(""); router.push(`${pathname}?aba=orcamentos`); }}>
            Limpar
          </Button>
        )}
      </form>
      {busca && (
        <p className="text-sm text-slate-600">
          {orcamentos.length} {orcamentos.length === 1 ? "orçamento contém" : "orçamentos contêm"} “{busca}” (no PDF, número, descrição ou observações).
        </p>
      )}

      {orcamentos.length === 0 ? (
        <Card>
          <EmptyState
            title={busca ? "Nada encontrado" : "Nenhum orçamento ainda"}
            description={busca ? "Nenhum orçamento deste cliente tem esse texto." : "Quando o cliente aprovar, toque em “Anexar orçamento aprovado”."}
          />
        </Card>
      ) : (
        <ol className="relative space-y-3 border-l-4 border-slate-200 pl-5" aria-label="Histórico de orçamentos">
          {orcamentos.map((o) => {
            const ativo = statusAtivo(o.status);
            const atrasou = o.status === "entregue" && o.entregue_em && o.prazo_entrega && o.entregue_em > o.prazo_entrega;
            return (
              <li key={o.id} className="relative">
                <span className={cn("absolute -left-[1.95rem] top-5 h-4 w-4 rounded-full border-4 border-white", ativo ? "bg-brand" : o.status === "entregue" ? "bg-emerald-500" : "bg-slate-400")} aria-hidden />
                <Card className={cn("p-4", !ativo && "bg-slate-50")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                        <FileText className="h-5 w-5 text-slate-400" aria-hidden />
                        {o.numero ? `Orçamento ${o.numero}` : "Orçamento"}
                        {o.valor_total ? <span className="text-base font-bold text-slate-600">· {formatBRL(Number(o.valor_total))}</span> : null}
                      </p>
                      {o.descricao && <p className="text-slate-700">{o.descricao}</p>}
                      <p className="mt-1 text-sm text-slate-500">
                        Aprovado em {formatDataBR(o.data_aprovacao)}
                        {o.data_orcamento && <> · orçado em {formatDataBR(o.data_orcamento)}</>}
                        {o.entregue_em && (
                          <>
                            {" "}· entregue em {formatDataBR(o.entregue_em)}{" "}
                            <span className={cn("font-semibold", atrasou ? "text-red-700" : "text-emerald-700")}>
                              ({atrasou ? `${diasEntre(o.prazo_entrega!, o.entregue_em)} dia(s) de atraso` : "no prazo"})
                            </span>
                          </>
                        )}
                      </p>
                      {o.observacoes && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{o.observacoes}</p>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Entrega</span>
                      <PrazoBadge prazo={o.prazo_entrega} hoje={hoje} cfg={cfg} ativo={ativo} className="items-end" />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                      Situação
                      <select
                        value={o.status}
                        disabled={pending}
                        onChange={(e) => mudar(o.id, { status: e.target.value }, `Situação: ${rotuloStatus(e.target.value)}.`)}
                        className="h-10 rounded-xl border-2 border-slate-300 bg-white px-3"
                      >
                        {STATUS_ORCAMENTO.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </label>
                    {ativo && (
                      <>
                        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                          Prazo
                          <input
                            type="date"
                            defaultValue={o.prazo_entrega ?? ""}
                            disabled={pending}
                            onBlur={(e) => e.target.value && e.target.value !== o.prazo_entrega && mudar(o.id, { prazoEntrega: e.target.value }, "Prazo alterado.")}
                            className="h-10 rounded-xl border-2 border-slate-300 bg-white px-3"
                          />
                        </label>
                        <Button size="sm" variant="outline" disabled={pending} onClick={() => mudar(o.id, { status: "entregue" }, "Marcado como entregue hoje.")}>
                          <CheckCircle2 className="h-4 w-4" aria-hidden /> Entregue hoje
                        </Button>
                      </>
                    )}
                    <div className="ml-auto flex gap-2">
                      {o.arquivo_path && (
                        <Button size="sm" variant="outline" disabled={pending} onClick={() => abrir(o.id)}>
                          <ExternalLink className="h-4 w-4" aria-hidden /> Abrir PDF
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="text-red-700" disabled={pending} onClick={() => excluir(o)} aria-label={`Excluir orçamento ${o.numero ?? ""}`}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
