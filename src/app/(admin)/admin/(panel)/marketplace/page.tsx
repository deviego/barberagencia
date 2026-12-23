import { MarketplaceCard } from "@/features/disparos/components/marketplace-card";
import { getDisparosAccess } from "@/features/disparos/data";

export default async function MarketplacePage() {
  const access = await getDisparosAccess();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h3 font-bold text-text">Marketplace</h1>
        <p className="mt-1 max-w-2xl text-body text-text-2">
          Pacotes extras da Barber Agência. Nada é ativado sozinho: você solicita e a equipe confirma o pagamento.
        </p>
      </div>
      {access.ok ? (
        <MarketplaceCard schemaReady={access.schemaReady} status={access.status} />
      ) : (
        <p className="text-body text-danger">{access.error}</p>
      )}
    </div>
  );
}
