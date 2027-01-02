import { useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { usePortfolio } from "@/hooks/use-portfolio";
import { TRADES, type TradeKind } from "@/lib/trades";

const KEY = "ikainos-demo-provider";
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
/** Demo only: whose account to show */
export const viewAs = (id: string) => { try { localStorage.setItem(KEY, id); } catch { /* Blocked: the first one is shown. */ } listeners.forEach((l) => l()); };
const watch = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

export const isTradeKind = (v: unknown): v is TradeKind => typeof v === "string" && Object.hasOwn(TRADES, v);

/** The portfolio of whoever is signed in, and the trade their account is for. They choose the trade when they make the account. */
export const useMyTrade = () => {
  const { live, user, home } = usePortfolio();
  const as = useSyncExternalStore(watch, read, () => "");
  const mine = live ? home.trades[0] : home.trades.find((t) => t.id === as) ?? (as === "new" ? undefined : home.trades.find((t) => t.id === "sample-plumbing") ?? home.trades[0]);
  const chosen: unknown = user?.user_metadata.trade;
  // While they start a portfolio, the trade they picked is in the address
  const { pathname, search } = useLocation();
  const picked = pathname === "/portfolio" && !(live && mine) ? new URLSearchParams(search).get("trade") : null;
  return { mine, kind: isTradeKind(picked) ? picked : mine?.trade ?? (isTradeKind(chosen) ? chosen : undefined) };
};
