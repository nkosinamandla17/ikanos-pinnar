interface ChoiceProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string; swatch?: string }[];
  onChange: (value: T) => void;
}

/** A row of radio buttons drawn as one segmented control */
function Choice<T extends string>({ legend, name, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className={options.length > 4 ? "grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] rounded-xl bg-muted p-1" : "flex rounded-xl bg-muted p-1"}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-12 lg:min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1 text-center text-sm font-medium leading-tight has-[:checked]:bg-secondary has-[:checked]:text-secondary-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.swatch && <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/25" style={{ background: o.swatch }} />}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default Choice;
