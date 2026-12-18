import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ALERTA_PADRAO, type AlertaConfig, type Cliente, type Foto, type Orcamento } from "@/lib/clientes/prazos";

const COLS_ORC =
  "id, cliente_id, numero, descricao, valor_total, data_orcamento, data_aprovacao, prazo_entrega, status, entregue_em, observacoes, arquivo_path, arquivo_nome, tamanho, leitura, created_at, updated_at";

export type ClienteResumo = Cliente & { orcamentos: number; em_aberto: number; total_aprovado: number; proximo_prazo: string | null; ultimo_pedido: string | null };

export async function listClientes(): Promise<ClienteResumo[]> {
  const supabase = await createClient();
  const [c, o] = await Promise.all([
    supabase.from("clientes").select("*").order("razao_social").limit(2000),
    supabase.from("orcamentos").select("cliente_id, status, valor_total, prazo_entrega, data_aprovacao").limit(20000),
  ]);
  if (c.error) throw new Error(c.error.message);
  if (o.error) throw new Error(o.error.message);
  const por = new Map<string, { orcamentos: number; em_aberto: number; total_aprovado: number; proximo_prazo: string | null; ultimo_pedido: string | null }>();
  for (const r of o.data ?? []) {
    const s = por.get(r.cliente_id) ?? { orcamentos: 0, em_aberto: 0, total_aprovado: 0, proximo_prazo: null, ultimo_pedido: null };
    s.orcamentos++;
    if (r.status !== "cancelado") s.total_aprovado += Number(r.valor_total ?? 0);
    if (!["entregue", "cancelado"].includes(r.status)) {
      s.em_aberto++;
      if (r.prazo_entrega && (!s.proximo_prazo || r.prazo_entrega < s.proximo_prazo)) s.proximo_prazo = r.prazo_entrega;
    }
    if (!s.ultimo_pedido || r.data_aprovacao > s.ultimo_pedido) s.ultimo_pedido = r.data_aprovacao;
    por.set(r.cliente_id, s);
  }
  return ((c.data ?? []) as Cliente[]).map((cl) => ({
    ...cl,
    ...(por.get(cl.id) ?? { orcamentos: 0, em_aberto: 0, total_aprovado: 0, proximo_prazo: null, ultimo_pedido: null }),
  }));
}

export async function getCliente(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("clientes").select("*").eq("id", id).maybeSingle();
  return (data as Cliente | null) ?? null;
}

/** Histórico de orçamentos do cliente. `busca` procura também dentro do texto lido dos PDFs. */
export async function listOrcamentosCliente(clienteId: string, busca?: string) {
  const supabase = await createClient();
  let q = supabase.from("orcamentos").select(COLS_ORC).eq("cliente_id", clienteId).order("data_aprovacao", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
  const termo = (busca ?? "").trim().replace(/[%_,()*]/g, " ").slice(0, 80);
  if (termo) q = q.or(`texto_extraido.ilike.%${termo}%,numero.ilike.%${termo}%,descricao.ilike.%${termo}%,observacoes.ilike.%${termo}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Orcamento[];
}

export async function listFotos(clienteId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("cliente_fotos").select("*").eq("cliente_id", clienteId).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as Foto[];
}

export type OrcamentoComCliente = Orcamento & { cliente: { id: string; razao_social: string } };

/** Todos os orçamentos em aberto (aprovado, em produção, pronto), de todos os clientes. */
export async function listOrcamentosEmAberto(): Promise<OrcamentoComCliente[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orcamentos")
    .select(`${COLS_ORC}, cliente:clientes!inner(id, razao_social)`)
    .in("status", ["aprovado", "em_producao", "pronto"])
    .order("prazo_entrega", { ascending: true, nullsFirst: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as OrcamentoComCliente[];
}

/** Entregues nos últimos 90 dias (para a taxa de entrega no prazo). */
export async function listEntreguesRecentes(desde: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orcamentos")
    .select("id, prazo_entrega, entregue_em")
    .eq("status", "entregue")
    .gte("entregue_em", desde)
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; prazo_entrega: string | null; entregue_em: string | null }[];
}

export async function getAlertaConfig(userId: string): Promise<AlertaConfig> {
  const supabase = await createClient();
  const { data } = await supabase.from("alerta_config").select("ativo, antecedencia_dias, urgente_dias, intervalo_horas, ultimo_aviso").eq("user_id", userId).maybeSingle();
  return (data as AlertaConfig | null) ?? ALERTA_PADRAO;
}
