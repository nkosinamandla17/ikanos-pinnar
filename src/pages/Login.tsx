import { useState } from "react";
import { ArrowRight, Hammer, House, KeyRound, PiggyBank } from "lucide-react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import AuthForm, { type AuthMode } from "@/components/AuthForm";
import Choice from "@/components/Choice";
import { PageHead, SelectField } from "@/components/kit";
import tower from "@/assets/web/tower-900.webp";
import { useLinks } from "@/hooks/use-links";
import { isTradeKind } from "@/hooks/use-my-trade";
import { usePortfolio } from "@/hooks/use-portfolio";
import { TRADES, TRADE_KINDS } from "@/lib/trades";
import { NAMES, ROLES, START, isRole, sideOf, type Role } from "@/lib/role";

const TITLES = { in: "Sign in", up: "Create an account", forgot: "Reset your password", new: "Choose a new password" };

const DOORS = {
  owner: [KeyRound, "See every home, who lives there, the rent and the repairs, and send a tenant an invitation."],
  tenant: [House, "See one home: the rent to pay, the repairs, and messages with the property owner."],
  client: [PiggyBank, "See the money held for a building project abroad, and approve each payment."],
  trade: [Hammer, "For electricians, plumbers, builders and others: make a portfolio, and get requests from customers."],
} as const;

/** Nobody signs in to the demo, so the sides are simply doors */
const Doors = () => (
  <>
    <PageHead title="Choose a side">Each side has its own pages, so people only see what is theirs. In this demo you can open them all. The people and homes are made up.</PageHead>
    <ul className="wrap grid gap-4 pb-14 sm:grid-cols-2 xl:grid-cols-4">
      {ROLES.map((r) => {
        const [Icon, text] = DOORS[r];
        return (
          <li key={r}>
            <Link to={START[r]} className="group flex h-full flex-col items-start rounded-3xl bg-card p-6 hover:outline hover:outline-2 hover:outline-foreground">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-secondary text-secondary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
              <h2 className="mt-5 font-display text-3xl leading-none">{NAMES[r]}</h2>
              <p className="mb-5 mt-3 text-muted-foreground">{text}</p>
              <span className="mt-auto inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4">Open this side<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></span>
            </Link>
          </li>
        );
      })}
    </ul>
  </>
);

const NEW: Record<Role, string> = {
  owner: "Add your homes, then send each tenant their own invitation. We charge commission on the rent you collect. The rate is on the Rent page.",
  tenant: "",
  client: "Already buying or building with us? Use the email address you gave us, and your account appears once you confirm it.",
  trade: "Make your account, and start your portfolio. It is free, and we help you with it. If we have started one for you, use the email address you gave us.",
};

const Login = () => {
  const { live, ready, user, home } = usePortfolio();
  const { roles } = useLinks();
  const [params] = useSearchParams();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const wanted = params.get("side");
  // Someone who has just chosen their trade on the public page is probably new here
  const wantedTrade = params.get("trade") ?? new URLSearchParams(from?.split("?")[1]).get("trade") ?? "";
  const [side, setSide] = useState<Role>(isRole(wanted) ? wanted : sideOf(from ?? "") ?? "owner");
  const [chosen, setMode] = useState<AuthMode>(params.has("new") || isTradeKind(wantedTrade) ? "up" : "in");
  const [trade, setTrade] = useState(wantedTrade);
  const resetting = params.has("reset") && !!user;
  const mode = resetting ? "new" : chosen;

  if (!live) return <Doors />;
  if (user && ready && !resetting) {
    // They made this account from an invitation, and have only now confirmed their email
    const invite: unknown = user.user_metadata.invite;
    if (typeof invite === "string" && !home.leases.length) return <Navigate to={`/join#${invite}`} replace />;
    // Back to the page they asked for, if it is on a side of theirs
    const asked = sideOf(from ?? "");
    const mayOpen = (r: Role) => r === "client" || r === "trade" || roles.includes(r);
    const open = asked && mayOpen(asked) ? from! : START[side === "trade" || roles.includes(side) ? side : roles[0]];
    return <Navigate to={open} replace />;
  }

  return (
    <div className="wrap grid gap-10 py-6 lg:grid-cols-2 lg:gap-16">
      <img src={tower} alt="" className="hidden h-[40rem] w-full rounded-3xl object-cover lg:block" />
      <div className="w-full max-w-md self-center py-6">
        <h1 className="font-display text-5xl leading-none">{TITLES[mode]}</h1>
        {(mode === "in" || mode === "up") && <div className="mt-8"><Choice legend="I am here as" name="side" value={side} onChange={(v: Role) => setSide(v)} options={ROLES.map((r) => ({ value: r, label: NAMES[r] }))} /></div>}
        {mode === "up" && side === "tenant" ? (
          <div className="mt-6 space-y-6">
            <p className="text-lg">Tenants join with an invitation. Ask your property owner to send you your link, then open it. You can make your account there, and it goes straight to your home.</p>
            <Button variant="outline" className="h-11" onClick={() => setMode("in")}>I already have an account</Button>
          </div>
        ) : (
          <>
            {mode === "up" && <p className="mt-6 text-muted-foreground">{NEW[side]}</p>}
            {mode === "up" && side === "trade" && <SelectField id="my-trade" label="My trade" className="mt-6" value={isTradeKind(trade) ? trade : ""} onChange={setTrade}><option value="">Choose later</option>{TRADE_KINDS.map((k) => <option key={k} value={k}>{TRADES[k].label}</option>)}</SelectField>}
            <AuthForm mode={mode} onMode={setMode} side={side} trade={side === "trade" && isTradeKind(trade) ? trade : undefined} />
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
