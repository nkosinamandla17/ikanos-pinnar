import Choice from "@/components/Choice";
import RoofPaint, { Posts, eyeAt } from "@/components/RoofPaint";
import { ROOFS, ROOF_COLOURS, COVERS, colourOf, coverOf, coversFor, type Roof, type RoofChoice, type RoofColour } from "@/lib/roof";
import { roofShape, type P3 } from "@/lib/roof-shape";

const EYE = eyeAt(318);
const [W, D, H] = [17, 12.5, 8];
const SIDES: P3[][] = [[[-W, 0, D], [W, 0, D], [W, H, D], [-W, H, D]], [[-W, 0, -D], [-W, 0, D], [-W, H, D], [-W, H, -D]]];

/** A small picture of a house with this roof */
const RoofPicture = ({ roof }: { roof: Roof }) => {
  // A pyramid only comes to a point on a square house
  const [w, d] = roof === "pyramid" ? [14.5, 14.5] : [W, D];
  const fit = (p: P3): P3 => [(p[0] / W) * w, p[1], (p[2] / D) * d];
  const shape = roofShape(roof, { areas: [[-w, -d, w, d]], height: H, over: 1.8, wing: roof === "valley" ? { side: "front", at: 4, half: 7, reach: 8 } : roof === "cross" ? { side: "front", at: 0, half: 9, reach: 1 } : undefined });
  const { color } = ROOF_COLOURS[ROOFS[roof].colour];
  return (
    <svg viewBox="-27 -25.5 54 41" aria-hidden className="mx-auto h-auto w-full max-w-[5.5rem]">
      <Posts shape={shape} eye={EYE} front={false} />
      {SIDES.map((s, i) => <polygon key={i} points={EYE.path(s.map(fit))} fill={i ? "#efe8dc" : "#d9cfc0"} />)}
      <polygon points={EYE.path(([[-2, 0, D], [2, 0, D], [2, 6, D], [-2, 6, D]] as P3[]).map(fit))} fill="#6b4b36" />
      <Posts shape={shape} eye={EYE} front />
      <RoofPaint shape={shape} eye={EYE} roof={roof === "flat" ? "#8d8f8e" : color} wall="#e6ddcf" edge="#f6f4ef" />
    </svg>
  );
};

interface RoofPickerProps { name: string; value: RoofChoice; onChange: (value: RoofChoice) => void }

/** Every roof design with a picture, then what it is covered with */
const RoofPicker = ({ name, value, onChange }: RoofPickerProps) => {
  const design = ROOFS[value.roof];
  const covers = coversFor(value.roof);
  return (
    <div className="space-y-4">
      <fieldset aria-describedby={`${name}-note`}>
        <legend className="mb-1.5 text-sm font-semibold">Roof</legend>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
          {(Object.keys(ROOFS) as Roof[]).map((roof) => (
            <label key={roof} className="flex cursor-pointer flex-col items-center justify-start rounded-lg px-0.5 pb-1.5 pt-1 text-center text-[0.8125rem] font-medium leading-tight has-[:checked]:bg-secondary has-[:checked]:text-secondary-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
              <input type="radio" name={name} value={roof} checked={roof === value.roof} onChange={() => onChange({ ...value, roof })} className="sr-only" />
              <RoofPicture roof={roof} />
              {ROOFS[roof].label}
            </label>
          ))}
        </div>
        <p id={`${name}-note`} aria-live="polite" className="mt-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{design.label}.</span> {design.note} Slope: {design.slope}.</p>
      </fieldset>
      {covers.length > 1 && <Choice legend="Roof covering" name={`${name}-cover`} value={coverOf(value)} onChange={(cover) => onChange({ ...value, cover })} options={covers.map((c) => ({ value: c, label: COVERS[c] }))} />}
      {value.roof !== "flat" && (
        <Choice
          legend="Roof colour" name={`${name}-colour`} value={colourOf(value)} onChange={(roofColour) => onChange({ ...value, roofColour })}
          options={(Object.keys(ROOF_COLOURS) as RoofColour[]).map((c) => ({ value: c, label: ROOF_COLOURS[c].label, swatch: ROOF_COLOURS[c].color }))}
        />
      )}
    </div>
  );
};

export default RoofPicker;
