import { addDays, showDate, today } from "@/lib/dates";
import type { ClientAccount } from "@/lib/sales";
import { STATES, diaryOf, localDay, stageOf, stagesOf, type Works } from "@/lib/works";

/** The last seven days in a few lines, ready to send. It holds no amounts, because messages get passed on. */
export const weekText = (account: ClientAccount, w: Works, day = today()) => {
  const from = addDays(day, -6);
  const week = diaryOf(w, account.id).filter((u) => localDay(u.at) >= from && localDay(u.at) <= day).reverse();
  const days = new Set(week.filter((u) => u.workers > 0).map((u) => localDay(u.at))).size;
  const most = Math.max(0, ...week.map((u) => u.workers));
  const materials = week.map((u) => u.materials.trim().replace(/\.$/, "")).filter(Boolean);
  const stages = stagesOf(w, account.id).map((m) => ({ m, s: stageOf(m, w, day) }));
  const now = stages.find(({ s }) => !["paid", "passed", "asked", "approved"].includes(s.state));
  return [
    `${account.title}, ${account.place}. Week to ${showDate(day)}.`,
    week.length ? week.map((u) => `- ${showDate(localDay(u.at))}: ${/[.!?]$/.test(u.note.trim()) ? u.note.trim() : `${u.note.trim()}.`}`).join("\n") : "Nothing was written in the site diary this week.",
    days ? `People worked on ${days} ${days === 1 ? "day" : "days"}, up to ${most} at a time.` : "",
    materials.length ? `Materials used: ${materials.join("; ")}.` : "",
    now ? `Now: ${now.m.name}. ${STATES[now.s.state].staff === STATES[now.s.state].client ? STATES[now.s.state].client : now.s.state === "proposed" ? "Waiting for the client to agree" : now.s.state === "ready" ? "Waiting for inspection" : "On hold after an objection"}. It should be finished by ${showDate(now.m.due)}.` : stages.length ? "Every stage has passed its inspection." : "",
  ].filter(Boolean).join("\n\n");
};
