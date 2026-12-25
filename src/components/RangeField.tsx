interface RangeFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  onChange: (value: number) => void;
}

const RangeField = ({ id, label, display, onChange, ...range }: RangeFieldProps) => (
  <div>
    <div className="flex justify-between text-sm">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <output htmlFor={id} className="tabular-nums">{display}</output>
    </div>
    <input id={id} type="range" {...range} aria-valuetext={display} onChange={(e) => onChange(Number(e.target.value))} className="h-8 w-full cursor-pointer accent-secondary" />
  </div>
);

export default RangeField;
