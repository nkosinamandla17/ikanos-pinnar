import { BadgeCheck, Check, CircleDashed } from "lucide-react";
import { Tag } from "@/components/kit";
import { showDate } from "@/lib/dates";
import { CHECK_DAYS, verification, type Sale } from "@/lib/sales";

export const VerifiedTag = ({ sale }: { sale: Sale }) => {
  const v = verification(sale);
  return v.verified
    ? <Tag tone="good"><BadgeCheck className="-mt-0.5 mr-1 inline h-4 w-4" aria-hidden />Verified</Tag>
    : <Tag tone="warn">{v.done} of {v.total} checks done</Tag>;
};

export const CheckList = ({ sale }: { sale: Sale }) => {
  const v = verification(sale);
  return (
    <>
      <p className="max-w-[65ch] text-lg">
        {v.verified
          ? `Our staff have done all ${v.total} checks, the oldest on ${showDate(v.since!)}.`
          : `${v.done} of ${v.total} checks are done. Don't pay anything until the rest are finished.`} Checks count for {CHECK_DAYS} days. They don't replace your own lawyer's search.
      </p>
      <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
        {v.list.map((c) => (
          <li key={c.id} className="flex gap-4 border-b border-border py-4">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${c.state === "done" ? "bg-[#dcefdf] text-[#14532d]" : "bg-muted text-muted-foreground"}`}>{c.state === "done" ? <Check className="h-5 w-5" aria-hidden /> : <CircleDashed className="h-5 w-5" aria-hidden />}</span>
            <div>
              <h3 className="font-semibold">{c.label}</h3>
              <p className="text-muted-foreground">{c.how}</p>
              <p className="mt-1 text-sm font-semibold">{c.state === "done" ? `Done ${showDate(c.on!)}` : c.state === "old" ? `Last done ${showDate(c.on!)}, needs doing again` : "Not done yet"}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
