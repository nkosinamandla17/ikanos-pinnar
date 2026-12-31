import { addDays, showDate, today } from "@/lib/dates";
import { leaseEnd, type Lease, type Portfolio, type Unit } from "@/lib/property";

/** How long a link works. supabase/invitations.sql has the same number. */
export const INVITE_DAYS = 14;

/** A link that lets one tenant into their home here. It works once. */
export interface Invite {
  id: string;
  leaseId: string;
  /** The secret part of the link. Whoever has it can join, so only the property owner can read it. */
  token: string;
  created: string;
  expires: string;
  status: "sent" | "accepted" | "cancelled";
}

/** What someone who opens a link is told. Names are only given while the link still works. */
export type InviteView = { state: "open"; home: string; code: string; tenant: string; expires: string } | { state: "used" | "cancelled" | "expired" };

/** Where a tenant stands: in, holding a link, holding one that ran out, or never invited */
export const accessOf = (p: Portfolio, lease: Lease, day = today()): { state: "joined" | "invited" | "expired" | "none"; invite?: Invite } => {
  if (lease.joined) return { state: "joined" };
  const invite = p.invites.find((i) => i.leaseId === lease.id && i.status === "sent");
  return invite ? { state: invite.expires < day ? "expired" : "invited", invite } : { state: "none" };
};

const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/* ---------- Demo only. Live, the database does all of this in supabase/invitations.sql. ---------- */

const without = (p: Portfolio, leaseId: string): Invite[] => p.invites.map((i) => (i.leaseId === leaseId && i.status !== "cancelled" ? { ...i, status: "cancelled" } : i));

export const withInvite = (p: Portfolio, leaseId: string, day = today()): Portfolio =>
  ({ ...p, invites: [{ id: `i-${newToken()}`, leaseId, token: newToken(), created: day, expires: addDays(day, INVITE_DAYS), status: "sent" }, ...without(p, leaseId)] });

export const withoutTenant = (p: Portfolio, leaseId: string): Portfolio =>
  ({ ...p, invites: without(p, leaseId), leases: p.leases.map((l) => (l.id === leaseId ? { ...l, joined: null } : l)) });

export const viewInvite = (p: Portfolio, token: string, day = today()): InviteView | null => {
  const invite = p.invites.find((i) => i.token === token);
  const lease = p.leases.find((l) => l.id === invite?.leaseId);
  const unit = p.units.find((u) => u.id === lease?.unitId);
  if (!invite || !lease || !unit) return null;
  if (invite.status !== "sent") return { state: invite.status === "accepted" ? "used" : "cancelled" };
  if (invite.expires < day || leaseEnd(lease) < day) return { state: "expired" };
  return { state: "open", home: unit.name, code: unit.code, tenant: lease.tenant, expires: invite.expires };
};

export const withTenant = (p: Portfolio, token: string, day = today()): Portfolio => {
  if (viewInvite(p, token, day)?.state !== "open") return p;
  const { leaseId } = p.invites.find((i) => i.token === token)!;
  return { ...p, invites: p.invites.map((i) => (i.token === token ? { ...i, status: "accepted" } : i)), leases: p.leases.map((l) => (l.id === leaseId ? { ...l, joined: day } : l)) };
};

/* ---------- Sending it ---------- */

/** The secret comes after the #, a part of the address that browsers never send to any server */
export const inviteLink = (invite: Invite) => `${location.origin}${import.meta.env.BASE_URL}join#${invite.token}`;

export const firstName = (name: string) => name.trim().split(/\s+/)[0];

export const inviteText = (invite: Invite, lease: Lease, unit: Unit) =>
  `Hi ${firstName(lease.tenant)}, this is your invitation to ${unit.name} (${unit.code}) on Ikanós Pinnâh. Open the link to see your rent, report repairs and write to me: ${inviteLink(invite)}\nIt works once, until ${showDate(invite.expires)}. Please don't pass it on.`;

/** The number as WhatsApp wants it: 077 123 4567 is a Zimbabwean number, so it becomes 263771234567 */
export const whatsAppNumber = (phone = "") => {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  return digits.startsWith("0") ? `263${digits.slice(1)}` : digits;
};
