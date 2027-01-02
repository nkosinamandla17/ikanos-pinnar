import type { ChangeEvent } from "react";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { readPhoto } from "@/components/TicketDialog";

/** Several photos for one note. `live` opens the camera at once on a phone, so the photo is of this moment. */
const PhotoPicker = ({ photos, onChange, label, live = false, most = 6 }: { photos: string[]; onChange: (photos: string[]) => void; label: string; live?: boolean; most?: number }) => {
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, most - photos.length);
    e.target.value = "";
    try {
      onChange([...photos, ...await Promise.all(files.map(readPhoto))]);
    } catch {
      toast.error("That file couldn't be read as a photo. Try a JPG or PNG.");
    }
  };
  return (
    <div className="space-y-3">
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((src, i) => (
            <li key={src.slice(-60) + i} className="relative">
              <img src={src} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" />
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(photos.filter((_, k) => k !== i))} className="absolute right-0 top-0 grid h-12 w-12 place-items-center"><span className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-secondary-foreground"><X className="h-4 w-4" aria-hidden /></span></button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < most && (
        <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm font-medium hover:bg-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 lg:h-11">
          <Camera className="h-4 w-4" aria-hidden /> {photos.length ? "Add another photo" : label}
          <input type="file" accept="image/*" multiple={!live} {...(live ? { capture: "environment" as const } : {})} className="sr-only" onChange={pick} />
        </label>
      )}
    </div>
  );
};

export default PhotoPicker;
