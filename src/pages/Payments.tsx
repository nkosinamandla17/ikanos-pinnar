import { useState, type FormEvent } from "react";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Code from "@/components/Code";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { matches } from "@/lib/codes";
import { percentOf, sumOf } from "@/lib/commission";
import { copyText } from "@/lib/copy";
import { monthOf, showDate, showMonth, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { csv, isOverdue, lateCount, newId, type Payment } from "@/lib/property";
import { cash } from "@/lib/sales";

const Payments = () => {
  const { data, staff, add, update } = usePortfolio();
  const commission = percentOf(data, "rent");
  const day = today();
  const months = [...new Set([monthOf(day), ...data.payments.map((p) => monthOf(p.due)), ...data.expenses.map((e) => monthOf(e.date))])].sort().reverse();
  const [month, setMonth] = useState(months[0]);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState("");
  useArrival((sent) => { if (sent.find) { setTyped(""); setMonth(months[0]); } });
  const leaseOf = (p: Payment) => data.leases.find((l) => l.id === p.leaseId);
  const unitOf = (id?: string) => data.units.find((u) => u.id === id);
  const unitName = (id?: string) => unitOf(id)?.name ?? "Removed home";
  const rows = data.payments.filter((p) => monthOf(p.due) === month).sort((a, b) => Number(!!a.paidOn) - Number(!!b.paidOn));
  const shown = rows.filter((p) => { const l = leaseOf(p); const u = unitOf(l?.unitId); return matches(typed, l?.tenant, u?.name, u?.code, u?.address); });
  const owed = data.payments.filter((p) => isOverdue(p));
  const spent = [
    ...data.expenses.filter((e) => monthOf(e.date) === month).map((e) => ({ id: e.id, date: e.date, code: "", label: e.label, amount: e.amount })),
    ...data.tickets.filter((t) => t.closed && monthOf(t.closed) === month && t.cost > 0).map((t) => ({ id: t.id, date: t.closed!, code: unitOf(t.unitId)?.code ?? "", label: `${unitName(t.unitId)}: ${t.title}`, amount: t.cost })),
  ];
  const risky = data.leases.map((l) => ({ l, late: lateCount(data, l) })).filter((x) => x.late >= 2);

  const record = async (p: Payment) => {
    if (!await update("payments", p.id, { paidOn: day })) return;
    toast(`${money(p.amount)} from ${leaseOf(p)?.tenant} recorded.`, { action: { label: "Undo", onClick: () => update("payments", p.id, { paidOn: null }) } });
  };
  const remind = async (p: Payment) => {
    const l = leaseOf(p);
    const code = unitOf(l?.unitId)?.code;
    const text = `Hi ${l?.tenant.split(" ")[0]}, your rent of ${money(p.amount)} for ${unitName(l?.unitId)} was due on ${showDate(p.due)} and hasn't arrived yet.${code ? ` Please use ${code} as the payment reference.` : ""} If you've already paid, please ignore this. If something is wrong, let me know and we can work it out.`;
    if (await copyText(text, `Reminder copied. Paste it into a message to ${l?.phone || l?.email || l?.tenant}.`)) await update("payments", p.id, { remindedOn: day });
  };
  const exportCsv = () => {
    const lines = [
      ["Date", "Type", "Property code", "Home", "Description", "Amount", "Paid on"],
      ...rows.map((p) => [p.due, "Rent", unitOf(leaseOf(p)?.unitId)?.code ?? "", unitName(leaseOf(p)?.unitId), leaseOf(p)?.tenant ?? "", p.amount, p.paidOn ?? "Not paid"]),
      ...spent.map((e) => [e.date, "Cost", e.code, "", e.label, -e.amount, e.date]),
    ];
    const url = URL.createObjectURL(new Blob(["\ufeff", csv(lines)], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `ikanos-pinnah-${month}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const addExpense = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = String(f.get("date"));
    if (!await add("expenses", { id: newId("e"), label: String(f.get("label")).trim(), amount: Number(f.get("amount")), date })) return;
    setMonth(monthOf(date));
    toast("Cost added.");
    setAdding(false);
  };

  return (
    <>
      <PageHead title={owed.length ? `${money(owed.reduce((s, p) => s + p.amount, 0))} rent is late` : "No rent is late"}>
        Rent is charged on the 1st. Tenants pay you directly, for example by bank transfer, with the property code as the reference. When the money reaches your account, find the code here and press Record payment.
      </PageHead>
      <div className="wrap pb-14">
        {!staff && commission > 0 && (
          <p className="mb-8 max-w-[70ch] rounded-2xl bg-card px-5 py-4 text-lg">Ikanós Pinnâh charges {commission}% commission on each rent payment you record. {sumOf(data.commissions, "due") > 0 ? <strong>You owe {cash(sumOf(data.commissions, "due"))} now.</strong> : "You owe nothing now."}</p>
        )}
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-1 flex-wrap items-end gap-4 max-sm:basis-full">
            <SelectField id="month" label="Month" className="w-56 max-sm:w-full" value={month} onChange={setMonth}>{months.map((m) => <option key={m} value={m}>{showMonth(m)}</option>)}</SelectField>
            <div className="w-64 max-sm:w-full"><Field id="find-rent" label="Find" type="search" placeholder="Code, tenant or home" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
          </div>
          <Button variant="outline" className="h-11" onClick={exportCsv}><Download /> Download for Excel</Button>
        </div>
        <div className="grid gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-x-12">
          <Section title="Rent">
            <Rows>
              {shown.map((p) => {
                const l = leaseOf(p);
                return (
                  <Row key={p.id} className="sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:max-xl:grid-cols-1">
                    <div>
                      <p><strong>{l?.tenant ?? "Former tenant"}</strong>, {unitName(l?.unitId)} <Code>{unitOf(l?.unitId)?.code}</Code></p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2"><span className="tabular-nums">{money(p.amount)}</span>
                        {p.paidOn ? <Tag tone="good">Paid {showDate(p.paidOn)}</Tag> : <Tag tone={isOverdue(p) ? "bad" : "warn"}>{isOverdue(p) ? "Late since" : "Due"} {showDate(p.due)}</Tag>}
                        {!p.paidOn && p.reportedOn && <Tag tone="neutral">Tenant says paid {showDate(p.reportedOn)}</Tag>}
                        {!p.paidOn && p.remindedOn && <span className="text-muted-foreground">Reminder copied {showDate(p.remindedOn)}</span>}
                      </p>
                    </div>
                    {!p.paidOn && <div className="flex gap-2"><Button variant="outline" className="h-11" onClick={() => remind(p)}>Copy reminder</Button><Button variant="secondary" className="h-11" onClick={() => record(p)}>Record payment</Button></div>}
                  </Row>
                );
              })}
              {!shown.length && <Row>{rows.length ? "Nobody matches. Try part of the code, tenant or home." : "No rent was due this month."}</Row>}
            </Rows>
            {risky.length > 0 && <p className="mt-5 max-w-[60ch]"><strong>Likely to pay late again:</strong> {risky.map(({ l, late }) => `${l.tenant} (${late} late in six months)`).join(", ")}. A reminder before the 1st may help.</p>}
          </Section>
          <Section title="Costs" action={<Button variant="outline" className="h-11" onClick={() => setAdding(true)}><Plus /> Add</Button>}>
            <Rows>
              {spent.map((e) => <Row key={e.id} className="grid-cols-[minmax(0,1fr)_auto]"><span>{e.label}</span><span className="tabular-nums">{money(e.amount)}</span></Row>)}
              <Row className="grid-cols-[minmax(0,1fr)_auto] font-semibold"><span>Total</span><span className="tabular-nums">{money(spent.reduce((s, e) => s + e.amount, 0))}</span></Row>
            </Rows>
          </Section>
        </div>
      </div>
      {adding && (
        <Modal title="Add a cost" onClose={() => setAdding(false)}>
          <form onSubmit={addExpense} className="space-y-4">
            <Field id="label" name="label" label="What was it for?" required pattern=".*\S.*" maxLength={100} />
            <div className="grid grid-cols-2 gap-4"><Field id="amount" name="amount" label="Amount ($)" type="number" min={0.01} step="any" required /><Field id="date" name="date" label="Date" type="date" max={day} defaultValue={day} required /></div>
            <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={() => setAdding(false)}>Cancel</Button><Button className="h-11">Add cost</Button></div>
          </form>
        </Modal>
      )}
    </>
  );
};

export default Payments;
