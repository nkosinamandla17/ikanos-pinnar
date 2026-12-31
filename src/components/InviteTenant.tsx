import { useState } from "react";
import { Copy, Mail, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Code from "@/components/Code";
import { Field, Modal, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { copyText } from "@/lib/copy";
import { showDate } from "@/lib/dates";
import { INVITE_DAYS, accessOf, firstName, inviteLink, inviteText, whatsAppNumber } from "@/lib/invites";
import type { Lease } from "@/lib/property";

/** Whether a tenant can see their home here yet */
export const AccessTag = ({ lease }: { lease: Lease }) => {
  const { state, invite } = accessOf(usePortfolio().data, lease);
  if (state === "joined") return <Tag tone="good">Has joined</Tag>;
  if (state === "invited") return <Tag>Invited, not joined yet</Tag>;
  return state === "expired" ? <Tag tone="warn">Invitation ran out {showDate(invite!.expires)}</Tag> : <Tag tone="warn">Not invited yet</Tag>;
};

const send = "h-11 max-sm:px-2 max-sm:[&_svg]:hidden";

/** Makes a tenant's invitation link and helps the property owner send it. We never send it ourselves. */
const InviteTenant = ({ leaseId, onClose }: { leaseId: string; onClose: () => void }) => {
  const { live, data, invite, uninvite } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const lease = data.leases.find((l) => l.id === leaseId);
  const unit = data.units.find((u) => u.id === lease?.unitId);
  if (!lease || !unit) return null;
  const first = firstName(lease.tenant);
  const { state, invite: sent } = accessOf(data, lease);

  const act = async (work: Promise<boolean>, said: string) => {
    setBusy(true);
    const done = await work;
    setBusy(false);
    setSure(false);
    if (done) toast(said);
  };
  const make = () => act(invite(lease.id), state === "none" ? "The invitation is ready to send." : "New link ready. The old one no longer works.");

  if (state === "joined") {
    return (
      <Modal title={`${first} has joined`} note={`Since ${showDate(lease.joined!)}${lease.email ? `, with ${lease.email}` : ""}.`} onClose={onClose}>
        <p>{first} sees only {unit.name} <Code>{unit.code}</Code>: its rent, repairs and messages. Never your other homes or tenants.</p>
        {sure && <p className="rounded-xl bg-muted px-4 py-3">Shut {first} out? They would no longer see this home here. Your records of their rent and messages stay. To let them back in, send a new invitation.</p>}
        <div className="actions">
          {sure ? <><Button variant="outline" className="h-11" onClick={() => setSure(false)}>Keep {first}</Button><Button className="h-11" disabled={busy} onClick={() => act(uninvite(lease.id), `${first} can no longer see ${unit.name}.`)}>Shut {first} out</Button></>
            : <><Button variant="outline" className="h-11" onClick={() => setSure(true)}>Remove access</Button><Button className="h-11" onClick={onClose}>Close</Button></>}
        </div>
      </Modal>
    );
  }
  if (state !== "invited" || !sent) {
    return (
      <Modal title={`Invite ${lease.tenant}`} note={state === "expired" ? `The last link ran out on ${showDate(sent!.expires)}. Make a new one.` : `Make a link that lets ${first} into ${unit.name} here. It works once and runs out after ${INVITE_DAYS} days.`} onClose={onClose}>
        <div className="actions"><Button variant="outline" className="h-11" onClick={onClose}>Not now</Button><Button className="h-11" disabled={busy} onClick={make}>Make the link</Button></div>
      </Modal>
    );
  }
  const text = inviteText(sent, lease, unit);
  return (
    <Modal title={`Invite ${lease.tenant}`} note={`Send ${first} this link yourself, for example on WhatsApp. It works once, until ${showDate(sent.expires)}.`} onClose={onClose}>
      <div className="space-y-4">
        <Field id="invite-link" label={`Invitation link for ${unit.name}, ${unit.code}`} readOnly value={inviteLink(sent)} onFocus={(e) => e.target.select()} />
        <p>{first} will see only this home: its rent, repairs and messages. Never your other homes or tenants. Whoever opens the link first gets in, so send it to {first} only.</p>
        {!live && <p className="rounded-xl bg-muted px-4 py-3">In this demo the link only opens in this browser. <Link to={`/join#${sent.token}`} className="font-semibold underline underline-offset-4">Open it as {first}</Link></p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => act(uninvite(lease.id), "Invitation cancelled. The link no longer works.")}>Cancel invitation</Button>
          <Button variant="outline" className="h-11" disabled={busy} onClick={make}>Make a new link</Button>
        </div>
      </div>
      {/* Sending it is what people come for, so that sits where the thumb is. Three fit side by side on a small phone without their icons. */}
      <div className="actions">
        <Button asChild variant="outline" className={send}><a href={`mailto:${lease.email}?subject=${encodeURIComponent(`Your invitation to ${unit.name}`)}&body=${encodeURIComponent(text)}`}><Mail /> Email</a></Button>
        <Button asChild variant="outline" className={send}><a href={`https://wa.me/${whatsAppNumber(lease.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>
        <Button className={send} onClick={() => copyText(text, `Copied. Paste it into a message to ${first}.`)}><Copy /> Copy</Button>
      </div>
    </Modal>
  );
};

export default InviteTenant;
