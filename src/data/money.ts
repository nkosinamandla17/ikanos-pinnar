/**
 * Who holds the money of clients who build from abroad. Every page that speaks about it reads this file.
 *
 * Leave it at null until there is a signed agreement. The website then says plainly that nobody is named yet.
 * Fill it in only with facts a visitor can check, for example:
 *   { name: "Name of the bank", kind: "bank", account: "Ikanós Pinnâh Clients' Trust Account", licence: "Who licenses it, and the number", since: "2027-02-01" }
 *
 * kind: "bank"    an account at a bank, in our name but kept apart from our own money
 *       "lawyer"  a law firm's trust account
 *       "escrow"  a company with a licence to hold money for others. Only choose this when that licence exists.
 */
export interface Holder { name: string; kind: "bank" | "lawyer" | "escrow"; account: string; licence: string; since: string }

export const HOLDER = null as Holder | null;

export const HOLDER_KIND: Record<Holder["kind"], string> = {
  bank: "This is a separate bank account. It isn't a regulated escrow service.",
  lawyer: "This is a law firm's trust account. It isn't a regulated escrow service.",
  escrow: "This is a licensed escrow service.",
};
