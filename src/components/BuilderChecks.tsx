import { Check, CircleDashed } from "lucide-react";
import { Tag } from "@/components/kit";
import { showDate } from "@/lib/dates";
import { BUILDER_DAYS, builderChecks, type BuilderChecks as Checks } from "@/lib/works";

/** Says exactly what we did, and nothing when we did nothing */
export const CheckedTag = ({ checks }: { checks?: Checks }) => {
  const c = builderChecks(checks ?? {});
  return c.all ? <Tag tone="good">Checked by us, {c.total} of {c.total}</Tag> : c.done ? <Tag tone="warn">{c.done} of {c.total} checks done</Tag> : <Tag>Not checked by us</Tag>;
};

export const BuilderCheckList = ({ checks }: { checks: Checks }) => (
  <ul className="grid gap-x-10 sm:grid-cols-2">
    {builderChecks(checks).list.map((c) => (
      <li key={c.id} className="flex gap-4 border-b border-border py-4">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${c.state === "done" ? "bg-[#dcefdf] text-[#14532d]" : "bg-muted text-muted-foreground"}`}>{c.state === "done" ? <Check className="h-5 w-5" aria-hidden /> : <CircleDashed className="h-5 w-5" aria-hidden />}</span>
        <div>
          <h3 className="font-semibold">{c.label}</h3>
          <p className="text-muted-foreground">{c.how}</p>
          <p className="mt-1 text-sm font-semibold">{c.state === "done" ? `Done ${showDate(c.on!)}` : c.state === "old" ? `Last done ${showDate(c.on!)}, more than ${BUILDER_DAYS} days ago` : "Not done"}</p>
        </div>
      </li>
    ))}
  </ul>
);
