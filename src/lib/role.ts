import type { Portfolio } from "@/lib/property";

/** The platform has separate sides. Each has its own menu and pages, and people only see the sides they belong to. */
export type Role = "owner" | "tenant" | "client";
export const ROLES: Role[] = ["owner", "tenant", "client"];
export const isRole = (v: unknown): v is Role => ROLES.includes(v as Role);

export const START: Record<Role, string> = { owner: "/overview", tenant: "/tenant", client: "/account" };
export const NAMES: Record<Role, string> = { owner: "Property owner", tenant: "Tenant", client: "Buying or building" };

/**
 * The sides this person belongs to, their main one first. What they have here decides it: homes, a home they rent, or a client account.
 * `chosen` is the side picked when the account was made. It counts while there is nothing else to go by. The database checks every request itself.
 */
export const rolesOf = ({ staff, data, home, chosen }: { staff: boolean; data: Portfolio; home: Portfolio; chosen: unknown }): Role[] => {
  const has: Record<Role, boolean> = { owner: staff || data.units.length > 0, tenant: home.leases.length > 0, client: home.accounts.length + home.purchases.length > 0 };
  const weight = (r: Role) => (has[r] ? 2 : 0) + (r === chosen ? 1 : 0);
  const roles = ROLES.filter((r) => weight(r) > 0).sort((a, b) => weight(b) - weight(a));
  return roles.length ? roles : ["owner"];
};

/** Which side a page belongs to. Undefined for pages open to everyone. */
export const sideOf = (pathname: string): Role | undefined =>
  /^\/tenant\b/.test(pathname) ? "tenant" : /^\/account\b/.test(pathname) ? "client" : /^\/(overview|units|applications|maintenance|payments|messages|sales|funds|commission|builds|builders)\b/.test(pathname) ? "owner" : undefined;
