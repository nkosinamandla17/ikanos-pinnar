import { HOLDER, HOLDER_KIND } from "@/data/money";
import { showDate } from "@/lib/dates";

/** The plain answer to "who has my money?" */
const MoneyHolder = ({ className = "" }: { className?: string }) => (
  <div className={`max-w-[70ch] space-y-3 ${className}`}>
    {HOLDER ? (
      <>
        <p className="text-lg"><strong>{HOLDER.name}</strong> holds it, in the account "{HOLDER.account}", since {showDate(HOLDER.since)}.</p>
        <p>{HOLDER_KIND[HOLDER.kind]} {HOLDER.licence}</p>
      </>
    ) : (
      <>
        <p className="text-lg"><strong>We haven't named a bank or payment company here yet.</strong> Before you send anything, ask us in writing who holds the money and in which account. Then call that bank yourself to check.</p>
        <p>We are not a bank, and this is not a regulated escrow service.</p>
      </>
    )}
    <p>This website keeps the record: what came in, what was asked for, what you approved and what was paid. It can't move money by itself.</p>
  </div>
);

export default MoneyHolder;
