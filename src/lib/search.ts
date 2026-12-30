import type { Portfolio } from "@/lib/property";
import { leaseFor } from "@/lib/property";
import { nameOfHome } from "@/lib/todo";

export type FoundKind = "page" | "home" | "tenant" | "repair" | "applicant" | "sale" | "client";
export interface Found { kind: FoundKind; text: string; note: string; to: string; find?: string }

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Everything whose name or description has all the words typed. The closest names come first. */
export const search = (data: Portfolio, pages: [to: string, label: string][], staff: boolean, typed: string, most = 8): Found[] => {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const homes = data.units.map((unit) => ({ unit, lease: leaseFor(data, unit.id) }));
  const all: Found[] = [
    ...homes.map(({ unit, lease }): Found => ({ kind: "home", text: unit.name, note: lease ? `Home of ${lease.tenant}` : "Empty home", to: "/units", find: unit.name })),
    ...homes.flatMap(({ unit, lease }): Found[] => (lease ? [{ kind: "tenant", text: lease.tenant, note: `Tenant at ${unit.name}`, to: "/units", find: lease.tenant }] : [])),
    ...data.tickets.map((t): Found => ({ kind: "repair", text: t.title, note: `${t.status === "done" ? "Finished repair" : "Repair"} at ${nameOfHome(data, t.unitId)}`, to: "/maintenance", find: t.title })),
    ...data.applications.filter((a) => a.status !== "moved-in").map((a): Found => ({ kind: "applicant", text: a.name, note: `Applied to rent ${nameOfHome(data, a.unitId)}`, to: "/applications", find: a.name })),
    ...(staff ? data.sales.map((s): Found => ({ kind: "sale", text: s.name, note: `For sale, ${s.address}`, to: "/sales", find: s.name })) : []),
    ...(staff ? data.accounts.map((a): Found => ({ kind: "client", text: a.client, note: `Client account: ${a.title}`, to: "/funds", find: a.client })) : []),
    ...pages.map(([to, label]): Found => ({ kind: "page", text: label, note: "Open this page", to })),
  ];
  return all.flatMap((found) => {
    const [text, note] = [plain(found.text), plain(found.note)];
    if (!words.every((w) => text.includes(w) || note.includes(w))) return [];
    return [{ found, rank: text.startsWith(words[0]) ? 0 : text.includes(` ${words[0]}`) ? 1 : text.includes(words[0]) ? 2 : 3 }];
  }).sort((a, b) => a.rank - b.rank).slice(0, most).map((f) => f.found);
};
