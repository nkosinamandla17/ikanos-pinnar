import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageSquare, Wallet, Wrench } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import AuthForm, { type AuthMode } from "@/components/AuthForm";
import Code from "@/components/Code";
import tower from "@/assets/web/tower-900.webp";
import { useSignOut } from "@/hooks/use-links";
import { usePortfolio } from "@/hooks/use-portfolio";
import { TENANT_KEY } from "@/hooks/use-tenant-home";
import { showDate } from "@/lib/dates";
import { firstName, type InviteView } from "@/lib/invites";
import { START } from "@/lib/role";

const GAINS = [[Wallet, "See the rent you owe and what you have paid"], [Wrench, "Report a repair, with a photo"], [MessageSquare, "Write to the property owner"]] as const;

const CLOSED = {
  used: ["This invitation has already been used", "Each link works once. If you are the one who used it, sign in to see your home. If not, ask your property owner for a new link."],
  cancelled: ["This invitation was cancelled", "The property owner took it back or sent a newer one. Ask them for a new link."],
  expired: ["This invitation has run out", "Ask your property owner for a new link."],
  none: ["This link doesn't work", "Part of it may be missing. Open it again from your property owner's message, or ask them for a new one."],
  offline: ["We couldn't check your invitation", "Check your connection and try again."],
} as const;

const Frame = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="wrap grid gap-10 py-6 lg:grid-cols-2 lg:gap-16">
    <img src={tower} alt="" className="hidden h-[40rem] w-full rounded-3xl object-cover lg:block" />
    <div className="w-full max-w-md self-center py-6"><h1 className="font-display text-[clamp(2.4rem,5vw,3rem)] leading-none">{title}</h1>{children}</div>
  </div>
);

/** Where an invitation link opens. The secret is in the part of the address after the #. */
const Join = () => {
  const { live, ready, user, home, readInvite, acceptInvite } = usePortfolio();
  const token = useLocation().hash.slice(1);
  const navigate = useNavigate();
  const signOut = useSignOut();
  const [view, setView] = useState<InviteView | { state: "none" | "offline" } | undefined>(undefined);
  const [tries, setTries] = useState(0);
  const [mode, setMode] = useState<AuthMode>("up");
  const [busy, setBusy] = useState(false);

  const read = useRef(readInvite);
  read.current = readInvite;
  useEffect(() => {
    let current = true;
    setView(undefined);
    (token ? read.current(token) : Promise.resolve(null)).then((v) => current && setView(v ?? { state: "none" }), () => current && setView({ state: "offline" }));
    return () => { current = false; };
  }, [token, tries]);

  if (!view) return <Frame title="Your invitation"><p className="mt-6 text-lg" role="status">Checking your invitation…</p></Frame>;
  if (view.state !== "open") {
    const [title, text] = CLOSED[view.state];
    const joined = !!user && home.leases.length > 0;
    return (
      <Frame title={title}>
        <p className="mt-5 text-lg">{text}</p>
        <div className="dock mt-8">
          {view.state === "offline" ? <Button className="h-11" onClick={() => setTries(tries + 1)}>Try again</Button>
            : <Button asChild className="h-11"><Link to={joined || !live ? START.tenant : "/login?side=tenant"}>{joined || !live ? "Go to the tenant's side" : "Sign in as a tenant"}</Link></Button>}
        </div>
      </Frame>
    );
  }

  const join = async () => {
    setBusy(true);
    const lease = await acceptInvite(token);
    setBusy(false);
    if (!lease) return;
    // Someone who rents two homes lands on the one they have just joined
    try { localStorage.setItem(TENANT_KEY, JSON.stringify(lease)); } catch { /* It then opens on their first home */ }
    toast(`Welcome. You can now see ${view.home} here.`);
    navigate(START.tenant, { replace: true });
  };

  return (
    <Frame title={`You're invited to ${view.home}`}>
      <p className="mt-5 text-lg">This is for <strong>{view.tenant}</strong>, from the owner of <strong>{view.home}</strong> <Code>{view.code}</Code>. It works once, until {showDate(view.expires)}.</p>
      <ul className="mt-6 space-y-2.5">{GAINS.map(([Icon, text]) => <li key={text} className="flex items-center gap-3"><Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />{text}</li>)}</ul>
      {!live ? (
        <div className="mt-8">
          <div className="dock"><Button className="h-12 w-full text-base" disabled={busy} onClick={join}>Join as {firstName(view.tenant)}</Button></div>
          <p className="text-muted-foreground lg:mt-4">This is a demo, so there is no password. On the real site, {firstName(view.tenant)} makes an account here first.</p>
        </div>
      ) : !ready ? <p className="mt-8" role="status">One moment…</p> : user ? (
        <div className="mt-8">
          <p className="break-words">You're signed in as <strong>{user.email}</strong>.</p>
          <div className="dock mt-4"><Button className="h-12 w-full text-base" disabled={busy} onClick={join}>{busy ? "One moment…" : "Join this home"}</Button></div>
          <button type="button" className="mt-3 min-h-12 underline underline-offset-4" onClick={() => signOut(`/join#${token}`)}>Use another account</button>
        </div>
      ) : (
        <div className="mt-8 border-t border-border pt-6">
          <h2 className="font-display text-2xl leading-none">{mode === "up" ? "Create your account" : mode === "in" ? "Sign in to join" : "Reset your password"}</h2>
          <AuthForm mode={mode} onMode={setMode} side="tenant" invite={token} />
        </div>
      )}
    </Frame>
  );
};

export default Join;
