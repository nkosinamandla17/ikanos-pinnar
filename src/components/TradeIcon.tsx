import { BrickWall, DoorOpen, Droplets, Flame, Grid2x2, HardHat, House, PaintRoller, Sun, Zap, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { TRADES, TRADE_KINDS, type TradeKind } from "@/lib/trades";

// eslint-disable-next-line react-refresh/only-export-components
export const TRADE_ICONS: Record<TradeKind, LucideIcon> = { electrician: Zap, plumber: Droplets, builder: BrickWall, contractor: HardHat, carpenter: DoorOpen, roofer: House, tiler: Grid2x2, painter: PaintRoller, welder: Flame, solar: Sun };

/** Each trade has its own kind of account. Choosing one opens it. */
export const TradeTiles = ({ className }: { className: string }) => (
  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
    {TRADE_KINDS.map((k) => {
      const Icon = TRADE_ICONS[k];
      return <li key={k}><Link to={`/portfolio?trade=${k}`} className={`flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-4 text-center font-semibold leading-tight ${className}`}><Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden />{TRADES[k].label}</Link></li>;
    })}
  </ul>
);
