import { DESIGNS, type Design } from "@/lib/design";

interface DesignPickerProps { value: Design; onChange: (design: Design) => void }

/** The house designs side by side, each with a picture of the same house */
const DesignPicker = ({ value, onChange }: DesignPickerProps) => (
  <fieldset aria-describedby="design-note" className="min-w-0">
    <legend className="mb-1.5 text-sm font-semibold">Choose a design</legend>
    <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-3 pt-1">
      {(Object.keys(DESIGNS) as Design[]).map((design) => (
        <label key={design} className="relative w-36 shrink-0 cursor-pointer snap-start overflow-hidden rounded-2xl bg-card text-center text-sm font-medium leading-tight text-card-foreground has-[:checked]:bg-secondary has-[:checked]:text-secondary-foreground has-[:checked]:ring-2 has-[:checked]:ring-secondary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
          <input type="radio" name="plan-design" value={design} checked={design === value} onChange={() => onChange(design)} className="sr-only" />
          <img src={`${import.meta.env.BASE_URL}designs/${design}.webp`} width={320} height={208} alt="" loading="lazy" className="block w-full" />
          <span className="block px-2 py-2">{DESIGNS[design].label}</span>
        </label>
      ))}
    </div>
    <p id="design-note" aria-live="polite" className="text-sm"><span className="font-semibold">{DESIGNS[value].label}.</span> {DESIGNS[value].note}</p>
  </fieldset>
);

export default DesignPicker;
