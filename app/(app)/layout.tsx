import { AppShell } from "@/components/shared/app-shell";
import { podeClientes, requireUser } from "@/lib/auth/session";
import { getAlertaConfig, listOrcamentosEmAberto } from "@/services/clientes";
import { AvisoPrazos, type ItemAviso } from "@/components/clientes/aviso-prazos";
import { NIVEL_INFO, deveAvisar, hojeBR, nivelPrazo, textoPrazo } from "@/lib/clientes/prazos";
import type { Profile } from "@/types";

/** Aviso de prazos (Administrador e Comercial): pedidos atrasados ou dentro da antecedência escolhida. */
async function avisoPrazos(profile: Profile) {
  if (!podeClientes(profile.role)) return null;
  try {
    const cfg = await getAlertaConfig(profile.id);
    if (!cfg.ativo || !deveAvisar(cfg, new Date(), true)) return null;
    const hoje = hojeBR();
    const itens: ItemAviso[] = (await listOrcamentosEmAberto())
      .map((o) => ({ o, nivel: nivelPrazo(o.prazo_entrega, hoje, cfg) }))
      .filter((x) => ["atrasado", "hoje", "urgente", "atencao"].includes(x.nivel))
      .sort((a, b) => NIVEL_INFO[a.nivel].ordem - NIVEL_INFO[b.nivel].ordem || (a.o.prazo_entrega ?? "").localeCompare(b.o.prazo_entrega ?? ""))
      .map(({ o, nivel }) => ({ id: o.id, cliente: o.cliente.razao_social, clienteId: o.cliente.id, numero: o.numero, texto: textoPrazo(o.prazo_entrega, hoje), nivel }));
    if (!itens.length) return null;
    return <AvisoPrazos itens={itens} intervaloHoras={cfg.intervalo_horas} />;
  } catch {
    return null; // antes da migração 0021 (ou se o banco falhar) o sistema segue sem o aviso
  }
}

export default async function PrivateLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireUser({ permitirComercial: true });
  const aviso = await avisoPrazos(profile);
  return (
    <AppShell nome={profile.nome} role={profile.role}>
      {children}
      {aviso}
    </AppShell>
  );
}
