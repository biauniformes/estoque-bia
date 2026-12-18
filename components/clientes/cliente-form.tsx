"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { atualizarClienteAction, criarClienteAction, type ClienteInput } from "@/app/actions/clientes";
import { formatCnpj, soDigitos, type Cliente } from "@/lib/clientes/prazos";

const VAZIO: Required<ClienteInput> = { cnpj: "", razao_social: "", responsavel: "", telefone: "", email: "", endereco: "", observacoes: "" };

function mascaraCnpj(v: string) {
  const d = soDigitos(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function mascaraTelefone(v: string) {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Formulário de cadastro/edição. Sem `cliente` = novo cliente (abre a página dele ao salvar). */
export function ClienteForm({ cliente, onDone }: { cliente?: Cliente; onDone?: () => void }) {
  const router = useRouter();
  const [v, setV] = React.useState<Required<ClienteInput>>(() =>
    cliente
      ? {
          cnpj: cliente.cnpj ? formatCnpj(cliente.cnpj) : "",
          razao_social: cliente.razao_social,
          responsavel: cliente.responsavel ?? "",
          telefone: cliente.telefone ? mascaraTelefone(cliente.telefone) : "",
          email: cliente.email ?? "",
          endereco: cliente.endereco ?? "",
          observacoes: cliente.observacoes ?? "",
        }
      : VAZIO,
  );
  const [erros, setErros] = React.useState<Record<string, string>>({});
  const [pending, start] = React.useTransition();
  const set = (k: keyof ClienteInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const val = k === "cnpj" ? mascaraCnpj(e.target.value) : k === "telefone" ? mascaraTelefone(e.target.value) : e.target.value;
    setV((o) => ({ ...o, [k]: val }));
    setErros((o) => ({ ...o, [k]: "" }));
  };

  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const dados = { ...v, telefone: soDigitos(v.telefone) };
      if (cliente) {
        const r = await atualizarClienteAction(cliente.id, dados);
        if (!r.ok) {
          setErros(r.fieldErrors ?? {});
          toast.error(r.error);
          return;
        }
        toast.success("Dados do cliente salvos.");
        router.refresh();
        onDone?.();
      } else {
        const r = await criarClienteAction(dados);
        if (!r.ok) {
          setErros(r.fieldErrors ?? {});
          toast.error(r.error);
          return;
        }
        toast.success("Cliente cadastrado.");
        onDone?.();
        router.push(`/clientes/${r.data.id}`);
      }
    });
  };

  return (
    <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="CNPJ" htmlFor="cnpj" error={erros.cnpj}>
        <Input id="cnpj" value={v.cnpj} onChange={set("cnpj")} inputMode="numeric" placeholder="00.000.000/0000-00" autoComplete="off" aria-invalid={!!erros.cnpj || undefined} />
      </Field>
      <Field label="Razão social *" htmlFor="razao_social" error={erros.razao_social}>
        <Input id="razao_social" value={v.razao_social} onChange={set("razao_social")} required maxLength={200} aria-invalid={!!erros.razao_social || undefined} />
      </Field>
      <Field label="Nome do responsável" htmlFor="responsavel" error={erros.responsavel}>
        <Input id="responsavel" value={v.responsavel} onChange={set("responsavel")} maxLength={120} />
      </Field>
      <Field label="Telefone" htmlFor="telefone" error={erros.telefone}>
        <Input id="telefone" value={v.telefone} onChange={set("telefone")} inputMode="tel" placeholder="(00) 00000-0000" />
      </Field>
      <Field label="E-mail" htmlFor="email" error={erros.email} className="sm:col-span-2">
        <Input id="email" type="email" value={v.email} onChange={set("email")} maxLength={160} aria-invalid={!!erros.email || undefined} />
      </Field>
      <Field label="Endereço" htmlFor="endereco" error={erros.endereco} className="sm:col-span-2">
        <Textarea id="endereco" value={v.endereco} onChange={set("endereco")} maxLength={400} className="min-h-20" placeholder="Rua, número, bairro, cidade/UF, CEP" />
      </Field>
      <Field label="Observações (opcional)" htmlFor="observacoes" className="sm:col-span-2">
        <Textarea id="observacoes" value={v.observacoes} onChange={set("observacoes")} maxLength={2000} className="min-h-20" />
      </Field>
      <div className="flex justify-end gap-3 sm:col-span-2">
        {onDone && (
          <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
            Cancelar
          </Button>
        )}
        <Button type="submit" loading={pending}>
          {cliente ? "Salvar dados" : "Cadastrar cliente"}
        </Button>
      </div>
    </form>
  );
}

export function NovoCliente() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <Plus className="h-5 w-5" aria-hidden /> Novo cliente
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo cliente</DialogTitle>
            <DialogDescription>Só a razão social é obrigatória; o resto pode ser completado depois.</DialogDescription>
          </DialogHeader>
          <ClienteForm onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
