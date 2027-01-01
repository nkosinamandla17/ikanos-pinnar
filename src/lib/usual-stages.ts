import { addDays } from "@/lib/dates";
import type { ClientAccount } from "@/lib/sales";
import { cents, type Milestone } from "@/lib/works";

/** What a house of 100 to 130 m² costs is split like this in our own list of materials (lib/bill.ts) */
export const USUAL: { name: string; deliverable: string; evidence: string; share: number; days: number }[] = [
  { name: "Foundation", deliverable: "Trenches dug to the depth on the plan, footings poured, and foundation walls built up to floor level.", evidence: "Photos of the open trenches before the concrete, the council's foundation inspection, and the length of every side measured.", share: 8, days: 21 },
  { name: "Floor slab", deliverable: "Fill packed down, plastic and mesh laid, and the slab poured level.", evidence: "Photos of the mesh before the concrete, the thickness of the slab, and its level at the four corners.", share: 6, days: 14 },
  { name: "Walls to wall plate", deliverable: "Inside and outside walls up to roof height, with lintels, brickforce, and every door and window opening in place.", evidence: "Walls and openings compared with the plan on the stand, and the corners checked with a level.", share: 12, days: 35 },
  { name: "Roof", deliverable: "Trusses tied down, roof covering on, and ridges and gutters fitted.", evidence: "Photos of the trusses and how they are tied down, and the truss maker's certificate.", share: 12, days: 28 },
  { name: "Windows, plaster, wiring and pipes", deliverable: "Windows and outside doors in, walls plastered, and wiring and pipes in the walls.", evidence: "Pipes tested under pressure, photos of the wiring before the plaster, and the electrician's certificate.", share: 35, days: 42 },
  { name: "Finishes and handover", deliverable: "Tiles, ceilings, paint, kitchen, bathrooms and inside doors done, and the stand cleared.", evidence: "A walk through every room, a list of anything left to put right, and the council's occupation certificate.", share: 27, days: 42 },
];
export const usualStages = (account: ClientAccount, start: string, id: () => string): Milestone[] => {
  let due = start;
  let left = account.budget;
  return USUAL.map((s, i) => {
    due = addDays(due, s.days);
    const budget = i === USUAL.length - 1 ? left : Math.round((account.budget * s.share) / 100 / 10) * 10;
    left = cents(left - budget);
    return { id: id(), accountId: account.id, step: i + 1, name: s.name, deliverable: s.deliverable, evidence: s.evidence, due, budget, agreed: null, ready: null };
  });
};
