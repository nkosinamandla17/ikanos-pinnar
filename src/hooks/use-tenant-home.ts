import { usePortfolio } from "@/hooks/use-portfolio";
import { useStored } from "@/hooks/use-stored";
import { leaseFor } from "@/lib/property";

/** Which home a tenant is looking at, for the few who rent more than one. In the demo it is whose side you are looking from. */
export const TENANT_KEY = "ikainos-tenant";
const isId = (v: unknown): v is string => typeof v === "string";

export const useTenantHome = () => {
  const { live, home } = usePortfolio();
  const [id, choose] = useStored(TENANT_KEY, live ? "" : "l2", isId);
  // Only people who have joined with an invitation have a side here
  const leases = home.units.flatMap((u) => { const l = leaseFor(home, u.id); return l?.joined ? [l] : []; });
  const lease = leases.find((l) => l.id === id) ?? leases[0];
  return { leases, lease, unit: home.units.find((u) => u.id === lease?.unitId), choose };
};
