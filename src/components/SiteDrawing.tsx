import { useMemo } from "react";
import { groundOf, northOf, sideLengths, type Needs, type Option, type Stand } from "@/lib/stand-plan";

const ARROW = { up: 0, right: 90, down: 180, left: 270 } as const;
const metres = (n: number) => `${Number(n.toFixed(1))} m`;

interface SiteDrawingProps { stand: Stand; needs: Pick<Needs, "gaps" | "corner" | "facing">; option?: Option; /** Writes the length of every side next to it */ lengths?: boolean; className?: string }

/** The stand from above with the road at the bottom, where a house may stand, and the house on it */
const SiteDrawing = ({ stand, needs, option, lengths = false, className = "" }: SiteDrawingProps) => {
  const { corners } = stand;
  const [w, h] = [Math.max(...corners.map((p) => p[0])), Math.max(...corners.map((p) => p[1]))];
  const big = Math.max(w, h);
  const [edge, road, text] = [big * (lengths ? 0.1 : 0.05), big * 0.12, big * (lengths ? 0.042 : 0.055)];
  const free = useMemo(() => {
    const { cell, w: across, h: down, free } = groundOf(stand, needs);
    const runs: string[] = [];
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      if (!free[j * across + i]) continue;
      const from = i;
      while (i < across && free[j * across + i]) i++;
      runs.push(`M${(from * cell).toFixed(2)} ${(j * cell).toFixed(2)}h${((i - from) * cell).toFixed(2)}v${(cell * 1.02).toFixed(3)}h${((from - i) * cell).toFixed(2)}z`);
    }
    return runs.join("");
  }, [stand, needs]);
  const size = sideLengths(corners);
  const middle = [corners.reduce((s, p) => s + p[0], 0) / corners.length, corners.reduce((s, p) => s + p[1], 0) / corners.length];
  const place = option?.place;
  const rooms = option?.layout.floors[0].rooms ?? [];
  const [x0, y1] = [Math.min(...rooms.map((r) => r.box[0])), Math.max(...rooms.map((r) => r.box[3]))];
  const left = edge + (needs.corner === "left" ? road : 0), right = edge + (needs.corner === "right" ? road : 0);
  const label = `The stand from above with the road at the bottom${needs.corner ? ` and another road on the ${needs.corner}` : ""}. ${option && place
    ? `The house is ${metres(place.w)} wide and ${metres(place.d)} deep, ${metres(place.x)} from the left and ${metres(h - place.y - place.d)} from the front of the stand.${option.later ? " Room for the main house is kept in front of it." : ""}`
    : "The lighter part shows where a house may stand."}`;

  return (
    <svg viewBox={`${-left} ${-edge} ${w + left + right} ${h + edge + road}`} role="img" aria-label={label} className={`block w-full ${className}`}>
      <rect x={-left} y={h} width={w + left + right} height={road} fill="#8d9296" />
      {needs.corner && <rect x={needs.corner === "left" ? -left : w + edge} y={-edge} width={road} height={h + edge + road} fill="#8d9296" />}
      <text x={w / 2} y={h + road * 0.66} textAnchor="middle" fontSize={text} fontWeight={600} fill="#101010">Road</text>
      <polygon points={corners.map((p) => p.join(",")).join(" ")} fill="#b9cf9f" stroke="#3f4d33" strokeWidth={big / 160} strokeLinejoin="round" />
      <path d={free} fill="#e6efd8" />
      {option?.later && (
        <g>
          <rect x={option.later.x} y={option.later.y} width={option.later.w} height={option.later.d} fill="#fff" fillOpacity={0.45} stroke="#4a4a4a" strokeWidth={big / 260} strokeDasharray={`${big / 60} ${big / 90}`} />
          <text x={option.later.x + option.later.w / 2} y={option.later.y + option.later.d / 2} dy="0.35em" textAnchor="middle" fontSize={text * 0.85} fill="#1c2a33">Later</text>
        </g>
      )}
      {place && rooms.map((r) => (
        <rect key={r.id} x={place.x + 0.115 + r.box[0] - x0} y={place.y + place.d - 0.115 - (y1 - r.box[1])} width={r.box[2] - r.box[0]} height={r.box[3] - r.box[1]} fill={r.id === "living" ? "#ffdf9e" : r.kind === "garage" ? "#d5d9db" : "#fff"} stroke="#1c2a33" strokeWidth={0.23} />
      ))}
      {lengths && corners.map(([x, y], i) => {
        const [p, q] = corners[(i + 1) % corners.length];
        if (size[i] < big * 0.06) return null;
        const [mx, my] = [(x + p) / 2, (y + q) / 2];
        const upright = Math.abs(p - x) < Math.abs(q - y);
        // On the inner side of the line, where there is always room
        const off = text * 0.95;
        const [tx, ty] = upright ? [mx + Math.sign(middle[0] - mx || 1) * off, my] : [mx, my + Math.sign(middle[1] - my || 1) * off];
        return <text key={i} x={tx} y={ty} dy="0.35em" textAnchor="middle" fontSize={text} fontWeight={600} fill="#1c2a33" transform={upright ? `rotate(-90 ${tx} ${ty})` : undefined}>{metres(size[i])}</text>;
      })}
      {needs.facing && (
        <g transform={`translate(${w - text * 1.1} ${text * 1.5}) rotate(${ARROW[northOf(needs.facing)]})`}>
          <circle r={text * 1.25} fill="#fff" stroke="#1c2a33" strokeWidth={big / 400} />
          <path d={`M0 ${-text * 1.05}L${text * 0.5} ${text * 0.25}H${-text * 0.5}Z`} fill="#b42318" />
          <text y={text * 0.72} dy="0.1em" textAnchor="middle" fontSize={text * 0.72} fontWeight={700} fill="#1c2a33">N</text>
        </g>
      )}
    </svg>
  );
};

export default SiteDrawing;
