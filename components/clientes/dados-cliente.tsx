"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Mail, MapPin, Pencil, Phone, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ClienteForm } from "./cliente-form";
import { excluirClienteAction } from "@/app/actions/clientes";
import { formatTelefone, soDigitos, type Cliente } from "@/lib/clientes/prazos";

export function DadosCliente({ cliente, totalOrcamentos, totalFotos }: { cliente: Cliente; totalOrcamentos: number; totalFotos: number }) {
  const router = useRouter();
  const [editando, setEditando] = React.useState(false);
  const [pending, start] = React.useTransition();

  const excluir = () => {
    const msg = `Excluir ${cliente.razao_social}? Serão apagados também ${totalOrcamentos} orçamento(s) e ${totalFotos} foto(s). Isso não pode ser desfeito.`;
    if (!window.confirm(msg)) return;
    start(async () => {
      const r = await excluirClienteAction(cliente.id);
      if (r.ok) {
        toast.success("Cliente excluído.");
        router.push("/clientes");
      } else toast.error(r.error);
    });
  };

  if (editando)
    return (
      <Card className="p-5">
        <ClienteForm cliente={cliente} onDone={() => setEditando(false)} />
      </Card>
    );

  const zap = soDigitos(cliente.telefone ?? "");
  const linhas = [
    { icone: User, rotulo: "Responsável", valor: cliente.responsavel },
    { icone: Phone, rotulo: "Telefone", valor: cliente.telefone ? formatTelefone(cliente.telefone) : null, href: zap.length >= 10 ? `https://wa.me/55${zap}` : undefined },
    { icone: Mail, rotulo: "E-mail", valor: cliente.email, href: cliente.email ? `mailto:${cliente.email}` : undefined },
    { icone: MapPin, rotulo: "Endereço", valor: cliente.endereco },
  ];

  return (
    <Card className="p-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        {linhas.map((l) => (
          <div key={l.rotulo} className="flex gap-3">
            <l.icone className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden />
            <div className="min-w-0">
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{l.rotulo}</dt>
              <dd className="whitespace-pre-line break-words font-semibold">
                {l.valor ? (
                  l.href ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-orange-700 hover:underline">
                      {l.valor}
                    </a>
                  ) : (
                    l.valor
                  )
                ) : (
                  <span className="font-normal text-slate-400">não informado</span>
                )}
              </dd>
            </div>
          </div>
        ))}
        {cliente.observacoes && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Observações</dt>
            <dd className="whitespace-pre-line">{cliente.observacoes}</dd>
          </div>
        )}
      </dl>
      <div className="mt-5 flex flex-wrap justify-between gap-3 border-t border-slate-100 pt-4">
        <Button variant="ghost" className="text-red-700" onClick={excluir} loading={pending}>
          <Trash2 className="h-4 w-4" aria-hidden /> Excluir cliente
        </Button>
        <Button variant="outline" onClick={() => setEditando(true)}>
          <Pencil className="h-4 w-4" aria-hidden /> Editar dados
        </Button>
      </div>
    </Card>
  );
}
