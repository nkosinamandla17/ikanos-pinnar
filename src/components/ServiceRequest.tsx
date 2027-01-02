import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field, Modal } from "@/components/kit";
import type { Provider } from "@/data/providers";
import { usePortfolio } from "@/hooks/use-portfolio";

/** Asking for a company through us. This is how a job is traced back to the site, so commission can be paid on it. */
const ServiceRequest = ({ company, partner, direct = true, onClose }: { company: Pick<Provider, "id" | "name">; partner: boolean; /** Their own phone number or website is on the page too */ direct?: boolean; onClose: () => void }) => {
  const { live, user, requestService } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    const sent = await requestService({ providerId: company.id, name: str("name"), email: str("email").toLowerCase(), phone: str("phone"), place: str("place"), need: str("need") });
    setBusy(false);
    if (!sent) return;
    toast(live ? "Request sent. We'll contact you about it." : "Request saved in this browser. Nothing was sent to the company.");
    onClose();
  };
  return (
    <Modal title={`Ask for ${company.name}`} note={live ? "Tell us what you need and we'll pass it on." : "Demo form: use made-up details. They're saved in this browser only, and the company won't see them."} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="job-need">What do you need?</Label><Textarea id="job-need" name="need" className="min-h-24 bg-card text-base" required maxLength={1000} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="job-place" name="place" label="Where in Zimbabwe" required pattern=".*\S.*" maxLength={120} />
          <Field id="job-name" name="name" label="Full name" autoComplete="name" required pattern=".*\S.*" maxLength={80} />
          <Field id="job-email" name="email" label="Email" type="email" autoComplete="email" required maxLength={120} defaultValue={user?.email} />
          <Field id="job-phone" name="phone" label="Phone, with country code" type="tel" autoComplete="tel" required minLength={5} maxLength={40} />
        </div>
        <p className="rounded-xl bg-muted px-4 py-3">
          {partner
            ? `We share these details with ${company.name}. If you hire them, they pay us a commission.`
            : `We don't have an agreement with ${company.name} yet. We'll ask them for one first, so an answer can take longer. If they agree, we share these details with them, and they pay us a commission if you hire them.${direct ? " You can also contact them yourself." : ""}`}
        </p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Send request</Button></div>
      </form>
    </Modal>
  );
};

export default ServiceRequest;
