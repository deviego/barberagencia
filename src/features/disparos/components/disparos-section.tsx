import { DisparosLocked } from "@/features/disparos/components/disparos-locked";
import { DisparosTools } from "@/features/disparos/components/disparos-tools";
import { getDisparosAccess, getDisparosCatalog } from "@/features/disparos/data";
import { canUseDisparos } from "@/features/disparos/rules";

/** Aba Disparos do Marketing Place. O bloqueio é do pacote, não do plano. */
export async function DisparosSection() {
  const access = await getDisparosAccess();
  if (!access.ok) return <p className="text-body text-danger">{access.error}</p>;
  if (!access.schemaReady || !canUseDisparos(access.status)) {
    return <DisparosLocked status={access.status} schemaReady={access.schemaReady} />;
  }
  const catalog = await getDisparosCatalog();
  if (!catalog.ok) return <p className="text-body text-danger">{catalog.error}</p>;
  return (
    <DisparosTools
      appointments={catalog.appointments}
      clients={catalog.clients}
      clientsTruncated={catalog.clientsTruncated}
    />
  );
}
