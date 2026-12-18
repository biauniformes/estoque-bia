"use client";

import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/states";
import { PrazoBadge } from "./prazo-badge";
import { formatBRL } from "@/lib/utils";
import { formatCnpj, formatDataBR, formatTelefone, soDigitos, type AlertaConfig } from "@/lib/clientes/prazos";
import type { ClienteResumo } from "@/services/clientes";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ListaClientes({ clientes, hoje, cfg }: { clientes: ClienteResumo[]; hoje: string; cfg: AlertaConfig }) {
  const [busca, setBusca] = React.useState("");
  const [ordem, setOrdem] = React.useState<"nome" | "prazo" | "valor">("nome");

  const lista = React.useMemo(() => {
    const t = norm(busca.trim());
    const dig = soDigitos(busca);
    const f = clientes.filter(
      (c) =>
        !t ||
        norm(`${c.razao_social} ${c.responsavel ?? ""} ${c.email ?? ""} ${c.endereco ?? ""}`).includes(t) ||
        (dig.length >= 3 && (`${c.cnpj ?? ""}`.includes(dig) || `${c.telefone ?? ""}`.includes(dig))),
    );
    if (ordem === "prazo") return [...f].sort((a, b) => (a.proximo_prazo ?? "9999").localeCompare(b.proximo_prazo ?? "9999"));
    if (ordem === "valor") return [...f].sort((a, b) => b.total_aprovado - a.total_aprovado);
    return f;
  }, [clientes, busca, ordem]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, CNPJ, responsável, telefone…"
            aria-label="Buscar cliente"
            className="h-12 w-full rounded-xl border-2 border-slate-300 bg-white pl-11 pr-4 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200"
          />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          Ordenar
          <select value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)} className="h-12 rounded-xl border-2 border-slate-300 bg-white px-3">
            <option value="nome">Nome</option>
            <option value="prazo">Próximo prazo</option>
            <option value="valor">Total aprovado</option>
          </select>
        </label>
      </div>
      {lista.length === 0 ? (
        <EmptyState
          title={clientes.length ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}
          description={clientes.length ? "Tente outra busca." : "Toque em “Novo cliente” para cadastrar o primeiro."}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <caption className="sr-only">Clientes cadastrados</caption>
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Contato</th>
                <th className="px-4 py-3 text-right">Orçamentos</th>
                <th className="px-4 py-3 text-right">Total aprovado</th>
                <th className="px-4 py-3">Próxima entrega</th>
                <th className="px-4 py-3">Último pedido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lista.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/clientes/${c.id}`} className="font-bold hover:text-orange-700 hover:underline">
                      {c.razao_social}
                    </Link>
                    {c.cnpj && <span className="block font-mono text-xs text-slate-500">{formatCnpj(c.cnpj)}</span>}
                  </td>
                  <td className="px-4 py-3">
                    {c.responsavel && <span className="block font-semibold">{c.responsavel}</span>}
                    {c.telefone && <span className="block text-slate-600">{formatTelefone(c.telefone)}</span>}
                    {!c.responsavel && !c.telefone && <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {c.orcamentos}
                    {c.em_aberto > 0 && <span className="block text-xs font-semibold text-orange-700">{c.em_aberto} em aberto</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.total_aprovado ? formatBRL(c.total_aprovado) : "—"}</td>
                  <td className="px-4 py-3">{c.proximo_prazo ? <PrazoBadge prazo={c.proximo_prazo} hoje={hoje} cfg={cfg} /> : <span className="text-slate-400">—</span>}</td>
                  <td className="px-4 py-3 tabular-nums">{formatDataBR(c.ultimo_pedido)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
