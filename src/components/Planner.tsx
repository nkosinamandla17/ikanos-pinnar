import { useState } from "react";
import { Link } from "react-router-dom";
import { Copy, FolderPlus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Choice from "@/components/Choice";
import HouseModel from "@/components/HouseModel";
import RangeField from "@/components/RangeField";
import RoofPicker from "@/components/RoofPicker";
import { DEFAULT_PLAN, LIMITS, STAGES, WALLS, floorArea, money, planCost, planRate, planSummary, type Plan, type Wall } from "@/lib/plan";
import { toFeet, toMetres } from "@/lib/units";

interface PlannerProps {
  plan: Plan;
  onChange: (plan: Plan) => void;
  onSave: () => void;
}

/** Feet to the nearest half metre */
const half = (feet: number) => Math.round(toMetres(feet) * 2) / 2;

const Planner = ({ plan, onChange, onSave }: PlannerProps) => {
  const [angle, setAngle] = useState(325);
  const [light, setLight] = useState<"day" | "evening">("day");
  const set = (part: Partial<Plan>) => onChange({ ...plan, ...part });
  const cost = planCost(plan);
  const area = floorArea(plan);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(planSummary(plan));
      toast("Plan copied. Paste it into a message to a contractor.");
    } catch {
      toast.error("Your browser blocked copying. Check its clipboard permission and try again.");
    }
  };

  const reset = () => {
    onChange(DEFAULT_PLAN);
    toast("Plan reset.", { action: { label: "Undo", onClick: () => onChange(plan) } });
  };

  return (
    <section id="planner" aria-labelledby="planner-title">
      <div className="wrap pb-6">
        <div className="flex flex-col gap-4 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-10 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-12">
          <div className="flex flex-col max-lg:contents lg:sticky lg:top-20 lg:self-start">
            <h1 id="planner-title" className="max-w-[15ch] font-display text-[clamp(2.6rem,5.4vw,4.25rem)] leading-[0.98]">
              Plan your house before you build it
            </h1>
            <p className="max-w-[46ch] text-lg lg:mt-3">Set the size and finish. The model and the cost update as you go. Already have a plan? <Link to="/floor-plan" className="underline underline-offset-4">Turn it into a 3D house</Link>.</p>
            <div className="flex items-center justify-center py-2 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:-mx-5 max-lg:bg-[#c9cfd1] sm:max-lg:-mx-10 lg:flex-1 [@media(max-height:500px)]:static">
              <HouseModel
                plan={plan}
                angle={angle}
                onAngleChange={setAngle}
                dimensions
                evening={light === "evening"}
                label={`Model of your plan: ${planSummary(plan)}`}
                className="max-h-[min(31rem,56vh)] w-full max-lg:max-h-[36svh]"
              />
            </div>
            <div className="mx-auto w-full max-w-sm space-y-3">
              <Choice legend="Light" name="light" value={light} onChange={(next) => setLight(next === "evening" ? "evening" : "day")} options={[{ value: "day", label: "Day" }, { value: "evening", label: "Evening" }]} />
              <RangeField id="plan-angle" label="Turn the model, or drag it" value={angle} min={0} max={360} step={5} display={`${angle}°`} onChange={setAngle} />
            </div>
          </div>

          <div className="space-y-4 rounded-3xl lg:self-start bg-card p-5 text-card-foreground">
            <div aria-live="polite">
              <p className="text-sm font-semibold">Estimated build cost</p>
              <p className="font-display text-5xl leading-none tabular-nums">{money(cost)}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{area.toLocaleString("en-US")} m² at ${planRate(plan)} per m²</p>
            </div>
            <Choice legend="Building" name="type" value={plan.type} onChange={(type) => set({ type, customRate: null })} options={[{ value: "house", label: "House" }, { value: "apartment", label: "Apartments" }]} />
            <div>
              <RangeField id="plan-width" label="Width" value={half(plan.width)} min={6.5} max={24} step={0.5} display={`${half(plan.width)} m`} onChange={(m) => set({ width: toFeet(m) })} />
              <RangeField id="plan-depth" label="Depth" value={half(plan.depth)} min={6.5} max={18} step={0.5} display={`${half(plan.depth)} m`} onChange={(m) => set({ depth: toFeet(m) })} />
              <RangeField id="plan-floors" label="Floors" value={plan.floors} min={LIMITS.floors[0]} max={LIMITS.floors[1]} display={String(plan.floors)} onChange={(floors) => set({ floors })} />
            </div>
            <RoofPicker name="roof" value={plan} onChange={({ roof, cover, roofColour }) => set({ roof, cover, roofColour })} />
            <Choice
              legend="Walls"
              name="wall"
              value={plan.wall}
              onChange={(wall) => set({ wall })}
              options={(Object.keys(WALLS) as Wall[]).map((w) => ({ value: w, label: w === "render" ? "White" : w[0].toUpperCase() + w.slice(1), swatch: WALLS[w].color }))}
            />
            <Choice legend="Finish quality" name="quality" value={plan.quality} onChange={(quality) => set({ quality, customRate: null })} options={[{ value: "basic", label: "Basic" }, { value: "premium", label: "Premium" }, { value: "luxury", label: "Luxury" }]} />
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="plan-rate" className="text-sm font-semibold">Cost per m² (US$)</label>
              <Input
                id="plan-rate"
                type="number"
                inputMode="decimal"
                min={0}
                value={planRate(plan)}
                onChange={(e) => set({ customRate: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })}
                className="h-11 w-28 text-right text-base"
              />
            </div>
            <div className="flex gap-2">
              <Button size="lg" className="flex-1 px-3 max-lg:hidden" onClick={onSave}><FolderPlus /> Save as project</Button>
              <Button size="lg" variant="outline" className="w-11 px-0" onClick={copy} aria-label="Copy plan summary" title="Copy plan summary"><Copy /></Button>
              <Button size="lg" variant="outline" className="w-11 px-0" onClick={reset} aria-label="Reset plan" title="Reset plan"><RotateCcw /></Button>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap">
        <div className="grid gap-8 rounded-[2rem] bg-secondary p-6 text-secondary-foreground sm:p-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <div>
            <h2 className="font-display text-4xl leading-none">Where the money goes</h2>
            <p className="mt-3 max-w-[40ch] text-secondary-foreground/80">
              A rough split of {money(cost)} by building stage. The rates are the middle of published 2026 estimates for Harare. They leave out land and council fees, and wall and roof choices don't change them, so enter your own cost per m² once you have a quote.
            </p>
          </div>
          <ul className="space-y-3">
            {STAGES.map((s) => (
              <li key={s.name} className="grid grid-cols-[5.5rem_minmax(0,1fr)_6rem] items-center gap-3">
                <span>{s.name}</span>
                <span className="h-7 bg-white/10"><span className="block h-full bg-white" style={{ width: `${s.share * 400}%` }} /></span>
                <span className="text-right font-semibold tabular-nums">{money(cost * s.share)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="dock lg:hidden">
        <p className="leading-tight"><span className="block text-xs text-muted-foreground">Estimated build cost</span><span className="font-display text-2xl leading-none tabular-nums">{money(cost)}</span></p>
        <Button onClick={onSave}><FolderPlus /> Save as project</Button>
      </div>
    </section>
  );
};

export default Planner;
