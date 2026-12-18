"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClientes } from "@/lib/auth/session";
import { isUuid } from "@/lib/utils";
import { dbErrorToResult } from "@/lib/errors";
import { textoDoPdf } from "@/lib/clientes/ler-pdf";
import { STATUS_ORCAMENTO, cnpjValido, hojeBR, isISO, lerTextoOrcamento, soDigitos, type LeituraOrcamento } from "@/lib/clientes/prazos";
import type { ActionResult } from "@/types";

const BUCKET = "clientes";
const MAX_BYTES = 5 * 1024 * 1024;
const FOTOS_OK = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

const falha = (error: string): Extract<ActionResult, { ok: false }> => ({ ok: false, error });
const refresh = (clienteId?: string) => {
  revalidatePath("/clientes");
  revalidatePath("/prazos");
  if (clienteId) revalidatePath(`/clientes/${clienteId}`);
};
const extDe = (nome: string) => (nome.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "bin";

// ------------------------------------------------------------------ clientes

const clienteSchema = z.object({
  cnpj: z
    .string()
    .trim()
    .transform(soDigitos)
    .refine((v) => v === "" || cnpjValido(v), "CNPJ inválido. Confira os números."),
  razao_social: z.string().trim().min(2, "Informe a razão social.").max(200),
  responsavel: z.string().trim().max(120),
  telefone: z.string().trim().max(40),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === "" || z.email().safeParse(v).success, "E-mail inválido."),
  endereco: z.string().trim().max(400),
  observacoes: z.string().trim().max(2000),
});
export type ClienteInput = z.input<typeof clienteSchema>;

function dadosCliente(input: ClienteInput) {
  const p = clienteSchema.safeParse(input);
  if (!p.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of p.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { erro: { ok: false as const, error: p.error.issues[0].message, fieldErrors } };
  }
  const d = p.data;
  return {
    dados: {
      cnpj: d.cnpj || null,
      razao_social: d.razao_social,
      responsavel: d.responsavel || null,
      telefone: d.telefone || null,
      email: d.email.toLowerCase() || null,
      endereco: d.endereco || null,
      observacoes: d.observacoes || null,
    },
  };
}

const cnpjDuplicado = (msg: string) => /clientes_cnpj_uq|duplicate key/i.test(msg);

export async function criarClienteAction(input: ClienteInput): Promise<ActionResult<{ id: string }>> {
  const profile = await requireClientes();
  const r = dadosCliente(input);
  if (r.erro) return r.erro;
  const supabase = await createClient();
  const { data, error } = await supabase.from("clientes").insert({ ...r.dados, created_by: profile.id }).select("id").single();
  if (error) return cnpjDuplicado(error.message) ? { ok: false, error: "Já existe um cliente com este CNPJ.", fieldErrors: { cnpj: "CNPJ já cadastrado." } } : dbErrorToResult(error);
  refresh();
  return { ok: true, data: { id: data.id as string }, message: "Cliente cadastrado." };
}

export async function atualizarClienteAction(id: string, input: ClienteInput): Promise<ActionResult> {
  await requireClientes();
  if (!isUuid(id)) return falha("Cliente inválido.");
  const r = dadosCliente(input);
  if (r.erro) return r.erro;
  const supabase = await createClient();
  const { error } = await supabase.from("clientes").update(r.dados).eq("id", id);
  if (error) return cnpjDuplicado(error.message) ? { ok: false, error: "Já existe um cliente com este CNPJ.", fieldErrors: { cnpj: "CNPJ já cadastrado." } } : dbErrorToResult(error);
  refresh(id);
  return { ok: true, data: undefined, message: "Dados salvos." };
}

export async function excluirClienteAction(id: string): Promise<ActionResult> {
  await requireClientes();
  if (!isUuid(id)) return falha("Cliente inválido.");
  const supabase = await createClient();
  const [f, o] = await Promise.all([
    supabase.from("cliente_fotos").select("arquivo_path").eq("cliente_id", id),
    supabase.from("orcamentos").select("arquivo_path").eq("cliente_id", id),
  ]);
  const paths = [...(f.data ?? []), ...(o.data ?? [])].map((x) => x.arquivo_path as string | null).filter((p): p is string => !!p);
  const { error } = await supabase.from("clientes").delete().eq("id", id);
  if (error) return dbErrorToResult(error);
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
  refresh();
  return { ok: true, data: undefined };
}

// ------------------------------------------------------------------ fotos

export async function enviarFotoAction(form: FormData): Promise<ActionResult<{ id: string }>> {
  const profile = await requireClientes();
  const clienteId = String(form.get("clienteId") ?? "");
  if (!isUuid(clienteId)) return falha("Cliente inválido.");
  const file = form.get("arquivo");
  if (!(file instanceof File) || file.size === 0) return falha("Escolha a foto.");
  if (file.size > MAX_BYTES) return falha(`"${file.name}" tem mais de 5 MB.`);
  if (!FOTOS_OK.includes(file.type)) return falha(`"${file.name}" não é uma foto (envie JPG, PNG ou WEBP).`);
  const legenda = String(form.get("legenda") ?? "").trim().slice(0, 200);

  const supabase = await createClient();
  const path = `${clienteId}/fotos/${randomUUID()}.${extDe(file.name)}`;
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) return falha("Não foi possível enviar a foto. Tente novamente.");
  const { data, error } = await supabase
    .from("cliente_fotos")
    .insert({ cliente_id: clienteId, legenda: legenda || null, arquivo_path: path, arquivo_nome: file.name.slice(0, 200), mime: file.type, tamanho: file.size, created_by: profile.id })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return dbErrorToResult(error);
  }
  revalidatePath(`/clientes/${clienteId}`);
  return { ok: true, data: { id: data.id as string } };
}

export async function excluirFotoAction(id: string): Promise<ActionResult> {
  await requireClientes();
  if (!isUuid(id)) return falha("Foto inválida.");
  const supabase = await createClient();
  const { data: f } = await supabase.from("cliente_fotos").select("arquivo_path, cliente_id").eq("id", id).maybeSingle();
  if (!f) return falha("Foto não encontrada.");
  const { error } = await supabase.from("cliente_fotos").delete().eq("id", id);
  if (error) return dbErrorToResult(error);
  await supabase.storage.from(BUCKET).remove([f.arquivo_path as string]);
  revalidatePath(`/clientes/${f.cliente_id}`);
  return { ok: true, data: undefined };
}

/** Links temporários (10 min) para mostrar as miniaturas das fotos. */
export async function urlsFotosAction(clienteId: string): Promise<ActionResult<Record<string, string>>> {
  await requireClientes();
  if (!isUuid(clienteId)) return falha("Cliente inválido.");
  const supabase = await createClient();
  const { data: fotos } = await supabase.from("cliente_fotos").select("id, arquivo_path").eq("cliente_id", clienteId).limit(1000);
  if (!fotos?.length) return { ok: true, data: {} };
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(fotos.map((f) => f.arquivo_path as string), 600);
  if (error || !data) return falha("Não foi possível carregar as fotos.");
  const porPath = new Map(data.map((d) => [d.path, d.signedUrl]));
  return { ok: true, data: Object.fromEntries(fotos.map((f) => [f.id as string, porPath.get(f.arquivo_path as string) ?? ""])) };
}

// ------------------------------------------------------------------ orçamentos

function pdfDoForm(form: FormData): File | string {
  const file = form.get("arquivo");
  if (!(file instanceof File) || file.size === 0) return "Escolha o PDF do orçamento.";
  if (file.size > MAX_BYTES) return "PDF maior que 5 MB. Reduza o arquivo e tente de novo.";
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return "Envie o orçamento em PDF.";
  return file;
}

async function lerPdf(file: File): Promise<{ texto: string; leitura: LeituraOrcamento }> {
  let texto = "";
  try {
    texto = await textoDoPdf(new Uint8Array(await file.arrayBuffer()));
  } catch {
    texto = "";
  }
  const leitura = lerTextoOrcamento(texto);
  if (!texto.trim()) leitura.avisos.unshift("Este PDF não tem texto (parece uma foto ou digitalização). Preencha os dados manualmente.");
  return { texto, leitura };
}

/** Passo 1: lê o PDF e devolve o que foi encontrado, para a pessoa conferir antes de salvar. */
export async function lerOrcamentoAction(form: FormData): Promise<ActionResult<LeituraOrcamento>> {
  await requireClientes();
  const file = pdfDoForm(form);
  if (typeof file === "string") return falha(file);
  const { leitura } = await lerPdf(file);
  return { ok: true, data: leitura };
}

const orcamentoSchema = z.object({
  clienteId: z.string().refine(isUuid, "Cliente inválido."),
  numero: z.string().trim().max(40),
  descricao: z.string().trim().max(300),
  valor: z.string().trim().max(30),
  dataOrcamento: z.string().refine((v) => v === "" || isISO(v), "Data do orçamento inválida."),
  dataAprovacao: z.string().refine(isISO, "Informe a data de aprovação."),
  prazoEntrega: z.string().refine(isISO, "Informe o prazo de entrega."),
  observacoes: z.string().trim().max(2000),
});

const valorDe = (v: string) => {
  if (!v) return null;
  const n = Number(v.includes(",") ? v.replace(/[R$\s.]/g, "").replace(",", ".") : v.replace(/[R$\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
};

/** Passo 2: guarda o PDF na pasta do cliente e cria o orçamento com o prazo conferido. */
export async function salvarOrcamentoAction(form: FormData): Promise<ActionResult<{ id: string }>> {
  const profile = await requireClientes();
  const get = (k: string) => String(form.get(k) ?? "");
  const p = orcamentoSchema.safeParse({
    clienteId: get("clienteId"),
    numero: get("numero"),
    descricao: get("descricao"),
    valor: get("valor"),
    dataOrcamento: get("dataOrcamento"),
    dataAprovacao: get("dataAprovacao"),
    prazoEntrega: get("prazoEntrega"),
    observacoes: get("observacoes"),
  });
  if (!p.success) return falha(p.error.issues[0].message);
  const valor = valorDe(p.data.valor);
  if (Number.isNaN(valor)) return falha("Valor total inválido.");
  if (p.data.prazoEntrega < p.data.dataAprovacao) return falha("O prazo de entrega está antes da data de aprovação. Confira as datas.");
  const file = pdfDoForm(form);
  if (typeof file === "string") return falha(file);

  const { texto, leitura } = await lerPdf(file);
  const supabase = await createClient();
  const path = `${p.data.clienteId}/orcamentos/${randomUUID()}.pdf`;
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
  if (up.error) return falha("Não foi possível enviar o PDF. Tente novamente.");

  const { data, error } = await supabase
    .from("orcamentos")
    .insert({
      cliente_id: p.data.clienteId,
      numero: p.data.numero || null,
      descricao: p.data.descricao || null,
      valor_total: valor,
      data_orcamento: p.data.dataOrcamento || null,
      data_aprovacao: p.data.dataAprovacao,
      prazo_entrega: p.data.prazoEntrega,
      observacoes: p.data.observacoes || null,
      arquivo_path: path,
      arquivo_nome: file.name.slice(0, 200),
      tamanho: file.size,
      texto_extraido: texto || null,
      leitura,
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return dbErrorToResult(error);
  }
  refresh(p.data.clienteId);
  return { ok: true, data: { id: data.id as string }, message: "Orçamento guardado." };
}

const STATUS_VALIDOS = STATUS_ORCAMENTO.map((s) => s.value) as string[];

export async function atualizarOrcamentoAction(
  id: string,
  changes: { status?: string; prazoEntrega?: string; entregueEm?: string; observacoes?: string },
): Promise<ActionResult> {
  await requireClientes();
  if (!isUuid(id)) return falha("Orçamento inválido.");
  const payload: Record<string, unknown> = {};
  if (changes.status !== undefined) {
    if (!STATUS_VALIDOS.includes(changes.status)) return falha("Situação inválida.");
    payload.status = changes.status;
    if (changes.status === "entregue") payload.entregue_em = changes.entregueEm && isISO(changes.entregueEm) ? changes.entregueEm : hojeBR();
    else payload.entregue_em = null;
  }
  if (changes.prazoEntrega !== undefined) {
    if (!isISO(changes.prazoEntrega)) return falha("Prazo de entrega inválido.");
    payload.prazo_entrega = changes.prazoEntrega;
  }
  if (changes.observacoes !== undefined) payload.observacoes = changes.observacoes.trim().slice(0, 2000) || null;
  if (Object.keys(payload).length === 0) return falha("Nada para alterar.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("orcamentos").update(payload).eq("id", id).select("cliente_id").maybeSingle();
  if (error) return dbErrorToResult(error);
  if (!data) return falha("Orçamento não encontrado.");
  refresh(data.cliente_id as string);
  return { ok: true, data: undefined };
}

export async function excluirOrcamentoAction(id: string): Promise<ActionResult> {
  await requireClientes();
  if (!isUuid(id)) return falha("Orçamento inválido.");
  const supabase = await createClient();
  const { data: o } = await supabase.from("orcamentos").select("arquivo_path, cliente_id").eq("id", id).maybeSingle();
  if (!o) return falha("Orçamento não encontrado.");
  const { error } = await supabase.from("orcamentos").delete().eq("id", id);
  if (error) return dbErrorToResult(error);
  if (o.arquivo_path) await supabase.storage.from(BUCKET).remove([o.arquivo_path as string]);
  refresh(o.cliente_id as string);
  return { ok: true, data: undefined };
}

/** Link temporário (2 min) para abrir/baixar um arquivo do cliente (PDF do orçamento ou foto). */
export async function urlArquivoAction(tipo: "orcamento" | "foto", id: string, baixar = false): Promise<ActionResult<{ url: string }>> {
  await requireClientes();
  if (!isUuid(id)) return falha("Arquivo inválido.");
  const supabase = await createClient();
  const tabela = tipo === "orcamento" ? "orcamentos" : "cliente_fotos";
  const { data: a } = await supabase.from(tabela).select("arquivo_path, arquivo_nome").eq("id", id).maybeSingle();
  if (!a?.arquivo_path) return falha("Arquivo não encontrado.");
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(a.arquivo_path as string, 120, baixar ? { download: (a.arquivo_nome as string) || true } : undefined);
  if (error || !data) return falha("Não foi possível abrir o arquivo.");
  return { ok: true, data: { url: data.signedUrl } };
}

// ------------------------------------------------------------------ alertas

const configSchema = z.object({
  ativo: z.boolean(),
  antecedencia_dias: z.number().int().min(0).max(365),
  urgente_dias: z.number().int().min(0).max(60),
  intervalo_horas: z.number().int().min(0).max(8760),
});

export async function salvarAlertaConfigAction(input: z.input<typeof configSchema>): Promise<ActionResult> {
  const profile = await requireClientes();
  const p = configSchema.safeParse(input);
  if (!p.success) return falha("Confira os números informados.");
  if (p.data.urgente_dias > p.data.antecedencia_dias) return falha("Os dias de “urgente” não podem ser maiores que a antecedência do aviso.");
  const supabase = await createClient();
  const { error } = await supabase.from("alerta_config").upsert({ user_id: profile.id, ...p.data, ultimo_aviso: null }, { onConflict: "user_id" });
  if (error) return dbErrorToResult(error);
  revalidatePath("/prazos");
  revalidatePath("/prazos/alertas");
  return { ok: true, data: undefined, message: "Preferências de aviso salvas." };
}

/** "Lembrar depois": registra que a pessoa viu o aviso; ele volta depois do intervalo escolhido. */
export async function marcarAvisoVistoAction(): Promise<ActionResult> {
  const profile = await requireClientes();
  const supabase = await createClient();
  const { data } = await supabase.from("alerta_config").select("user_id").eq("user_id", profile.id).maybeSingle();
  const agora = new Date().toISOString();
  const { error } = data
    ? await supabase.from("alerta_config").update({ ultimo_aviso: agora }).eq("user_id", profile.id)
    : await supabase.from("alerta_config").insert({ user_id: profile.id, ultimo_aviso: agora });
  if (error) return dbErrorToResult(error);
  return { ok: true, data: undefined };
}
