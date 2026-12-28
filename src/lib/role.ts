import type { Portfolio } from "@/lib/property";

export type Role = "manager" | "tenant" | "client";

/** What a signed-in person mainly comes here for. Someone new counts as a manager until they have a lease, an offer or an account. */
export const roleOf = ({ staff, data, home }: { staff: boolean; data: Portfolio; home: Portfolio }): Role =>
  staff || data.units.length ? "manager" : home.leases.length ? "tenant" : home.accounts.length + home.purchases.length ? "client" : "manager";

export const START: Record<Role, string> = { manager: "/overview", tenant: "/tenant", client: "/account" };
