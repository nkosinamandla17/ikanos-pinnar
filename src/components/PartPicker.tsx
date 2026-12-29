import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal, SelectField } from "@/components/kit";
import type { OpenPlan, Part } from "@/lib/open-plan";

interface PartPickerProps { open: OpenPlan; onPick: (open: OpenPlan, part?: Part) => void; onClose: () => void }

/** The whole drawing, to choose which part of it to build. Council sheets often hold several plans. */
const PartPicker = ({ open, onPick, onClose }: PartPickerProps) => {
  const [sheet, setSheet] = useState(open);
  const [picture, setPicture] = useState("");
  const [box, setBox] = useState<Part | null>(null);
  const start = useRef<[number, number] | null>(null);
  const image = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    void sheet.paint({ x: 0, y: 0, w: sheet.w, h: sheet.h }, 1100 / Math.max(sheet.w, sheet.h), 0).then((c) => { if (!gone) setPicture(c.toDataURL("image/jpeg", 0.7)); });
    return () => { gone = true; };
  }, [sheet]);

  const spot = (e: PointerEvent): [number, number] => {
    const b = image.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * sheet.w, Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) * sheet.h];
  };
  const move = (e: PointerEvent) => {
    if (!start.current) return;
    const [[x, y], [a, b]] = [start.current, spot(e)];
    setBox({ x: Math.min(x, a), y: Math.min(y, b), w: Math.abs(a - x), h: Math.abs(b - y) });
  };
  const good = box && box.w > sheet.w * 0.05 && box.h > sheet.h * 0.05 ? box : undefined;
  return (
    <Modal title="Which plan should we build?" note={`${sheet.pages > 1 ? "Choose the page, then use all of it or drag a box around one floor plan." : "Drag a box around one floor plan."} Leave out other drawings, tables and titles.`} onClose={onClose}>
      {sheet.pages > 1 && (
        <SelectField id="plan-page" label="Page" value={String(sheet.page)} onChange={(n) => { setBox(null); void sheet.turnTo(Number(n)).then(setSheet); }}>
          {Array.from({ length: Math.min(60, sheet.pages) }, (_, i) => <option key={i} value={i + 1}>Page {i + 1}</option>)}
        </SelectField>
      )}
      <div
        ref={image} className="relative mx-auto w-fit max-w-full cursor-crosshair touch-none select-none overflow-hidden border border-border"
        onPointerDown={(e) => { start.current = spot(e); setBox(null); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}
      >
        {picture ? <img src={picture} alt="Your whole drawing" draggable={false} className="block max-h-[55vh] max-w-full" /> : <p role="status" className="p-10">Opening the page…</p>}
        {box && <div className="absolute border-4 border-[#1d4ed8] bg-[#1d4ed8]/15" style={{ left: `${(box.x / sheet.w) * 100}%`, top: `${(box.y / sheet.h) * 100}%`, width: `${(box.w / sheet.w) * 100}%`, height: `${(box.h / sheet.h) * 100}%` }} />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" className="px-5" disabled={!good} onClick={() => onPick(sheet, good)}>Build this part</Button>
        <Button size="lg" variant="outline" className="px-5" onClick={() => onPick(sheet)}>Use the whole page</Button>
      </div>
    </Modal>
  );
};

export default PartPicker;
