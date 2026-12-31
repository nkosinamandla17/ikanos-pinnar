import { useState, type ChangeEvent, type FormEvent, type MouseEvent } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Modal, SelectField, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { today } from "@/lib/dates";
import { newId, triage, type Photo, type Priority, type Ticket } from "@/lib/property";

export const PRIORITY_TONE = { urgent: "bad", high: "warn", normal: "neutral" } as const;
/** How soon a repair is needed, in everyday words */
export const PRIORITY_WORD = { urgent: "Urgent", high: "Do soon", normal: "Normal" } as const;

/** Shrinks the photo so it fits in browser storage */
export const readPhoto = async (file: File) => {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.7);
};

export const PinnedPhoto = ({ photo, onPin }: { photo: Photo; onPin?: (pin: Photo["pin"]) => void }) => {
  const place = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // A keyboard press has no position, so it marks the middle
    onPin?.(e.detail === 0 ? { x: 50, y: 50 } : { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };
  const inside = (
    <>
      <img src={photo.src} alt="The problem" className="block max-h-80 w-auto rounded-md" />
      {photo.pin && <span className="absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-[0_0_0_3px_#000]" style={{ left: `${photo.pin.x}%`, top: `${photo.pin.y}%` }} />}
    </>
  );
  return onPin
    ? <button type="button" className="relative block cursor-crosshair" onClick={place} aria-label="Mark where the problem is on the photo">{inside}</button>
    : <span className="relative inline-block">{inside}</span>;
};

interface TicketDialogProps {
  /** Set for tenants, who can only report for their own home */
  leaseId?: string;
  source: Ticket["source"];
  text?: string;
  onClose: () => void;
}

const TicketDialog = ({ leaseId, source, text = "", onClose }: TicketDialogProps) => {
  const { data, add, reportTicket } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [unit, setUnit] = useState(data.units[0]?.id ?? "");
  const [title, setTitle] = useState(text);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [chosen, setChosen] = useState<Priority | null>(null);
  const guess = triage(title);
  const priority = chosen ?? guess.priority;

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto({ src: await readPhoto(file), pin: null });
    } catch {
      toast.error("That file couldn't be read as a photo. Try a JPG or PNG.");
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy || (!leaseId && !unit)) return;
    setBusy(true);
    const saved = leaseId ? await reportTicket(leaseId, { title: title.trim(), category: guess.category, priority, photo }) : await add("tickets", {
      id: newId("t"), unitId: unit, title: title.trim(), category: guess.category, priority, status: "new", source,
      created: today(), vendor: "", visit: null, closed: null, cost: 0, photo,
    });
    setBusy(false);
    if (!saved) return;
    toast(source === "tenant" ? "Repair reported. The property owner can see it now." : "Repair added.");
    onClose();
  };

  return (
    <Modal title={source === "tenant" ? "Report a repair" : "Add a repair"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {!leaseId && <SelectField id="ticket-unit" label="Which home?" value={unit} onChange={setUnit}>{data.units.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.code}</option>)}</SelectField>}
        <div className="space-y-1.5">
          <Label htmlFor="ticket-title">What's wrong?</Label>
          <Textarea id="ticket-title" className="text-base" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        {title.trim() && (
          <p className="flex flex-wrap items-center gap-2" aria-live="polite">
            <Tag tone={PRIORITY_TONE[priority]}>{PRIORITY_WORD[priority]}</Tag> <span className="text-muted-foreground">{guess.category} repair, sorted from your description</span>
          </p>
        )}
        {guess.priority === "urgent" && <p className="rounded-md bg-[#fbdcd8] p-3 text-[#8a1c12]">If anyone is in danger, or you smell gas or see fire, leave and call 999, or 112 from a cell phone, first.</p>}
        {source === "manager" && (
          <SelectField id="ticket-priority" label="How soon?" value={chosen ?? ""} onChange={(v) => setChosen((v || null) as Priority | null)}>
            <option value="">Decide for me ({PRIORITY_WORD[guess.priority].toLowerCase()})</option><option value="urgent">Urgent</option><option value="high">Do soon</option><option value="normal">Normal</option>
          </SelectField>
        )}
        {photo ? (
          <div className="space-y-2">
            <p>Tap the photo to mark the exact spot.</p>
            <PinnedPhoto photo={photo} onPin={(pin) => setPhoto({ ...photo, pin })} />
            <Button type="button" variant="outline" className="h-11" onClick={() => setPhoto(null)}>Remove photo</Button>
          </div>
        ) : (
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm font-medium hover:bg-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
            <Camera className="h-4 w-4" aria-hidden /> Add a photo (optional)
            <input type="file" accept="image/*" className="sr-only" onChange={pick} />
          </label>
        )}
        <div className="actions">
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button>
          <Button type="submit" className="h-11" disabled={busy}>{source === "tenant" ? "Send report" : "Add repair"}</Button>
        </div>
      </form>
    </Modal>
  );
};

export default TicketDialog;
