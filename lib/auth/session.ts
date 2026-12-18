import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRequestMeta } from "@/lib/request-meta";
import type { Profile } from "@/types";

/** Usuário autenticado + perfil. Usa getUser() (valida o token no Auth) e é memoizado por request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", auth.user.id).maybeSingle();
  return (data as Profile | null) ?? null;
});

/** Perfis que usam a área de Clientes e Prazos. */
export const podeClientes = (role: string) => role === "admin" || role === "comercial";

/**
 * Usuário logado e ativo. O perfil Comercial só usa Clientes e Prazos: qualquer outra tela
 * (estoque, entrada, saída…) manda para o painel de prazos.
 */
export async function requireUser(opts: { permitirComercial?: boolean } = {}): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (!profile.ativo) redirect("/auth/inactive");
  if (profile.role === "comercial" && !opts.permitirComercial) redirect("/prazos");
  return profile;
}

/** Área de Clientes, orçamentos e prazos: Administrador e Comercial. */
export async function requireClientes(): Promise<Profile> {
  const profile = await requireUser({ permitirComercial: true });
  if (!podeClientes(profile.role)) redirect("/");
  return profile;
}

/** Expedição e Corte só consultam: as telas de operação (entrada, saída, relatórios…) voltam para o início. */
export async function requireNotRestricted(): Promise<Profile> {
  const profile = await requireUser();
  if (profile.role === "expedicao" || profile.role === "corte") redirect("/");
  return profile;
}

/** Corte (talhador) não registra saída de nenhum tipo; Expedição pode usar a saída por OC. */
export async function requireNotCorte(): Promise<Profile> {
  const profile = await requireUser();
  if (profile.role === "corte") redirect("/");
  return profile;
}

/** Garante administrador no SERVIDOR. Tentativas de operadores ficam registradas na auditoria. */
export async function requireAdmin(): Promise<Profile> {
  const profile = await requireUser();
  if (profile.role !== "admin") {
    try {
      const supabase = await createClient();
      const { ip, ua } = await getRequestMeta();
      await supabase.rpc("log_audit_event", {
        p_action: "operacao_invalida",
        p_entity_type: "rota",
        p_entity_id: null,
        p_metadata: { motivo: "acesso_negado_area_administrativa" },
        p_ip: ip,
        p_ua: ua,
      });
    } catch {
      // auditoria é best-effort aqui; o bloqueio acontece de qualquer forma
    }
    redirect("/acesso-negado");
  }
  return profile;
}
