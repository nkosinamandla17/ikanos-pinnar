import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/kit";
import tower from "@/assets/web/tower-900.webp";
import { usePortfolio } from "@/hooks/use-portfolio";
import { START, roleOf } from "@/lib/role";
import { supabase } from "@/lib/supabase";

type Mode = "in" | "up" | "forgot";
const TITLES = { in: "Sign in", up: "Create an account", forgot: "Reset your password", new: "Choose a new password" };
const BUTTONS = { in: "Sign in", up: "Create account", forgot: "Email me a link", new: "Save password" };

const problem = (code?: string) => ({
  invalid_credentials: "That email and password don't match. Try again, or reset your password.",
  email_not_confirmed: "Confirm your email first. Look for our message in your inbox.",
  weak_password: "Choose a longer or less common password.",
  over_email_send_rate_limit: "Too many emails were sent just now. Wait a while and try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  same_password: "Choose a password you haven't used here before.",
}[code ?? ""] ?? "That didn't work. Check your connection and try again.");

const Login = () => {
  const { live, ready, user, staff, data, home } = usePortfolio();
  const [params] = useSearchParams();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const navigate = useNavigate();
  const [chosen, setMode] = useState<Mode>("in");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const resetting = params.has("reset") && !!user;
  const mode = resetting ? "new" : chosen;

  if (!live) return <Navigate to="/overview" replace />;
  if (user && ready && !resetting) {
    const role = roleOf({ staff, data, home });
    // Back to the page they asked for, unless it's a manager's page and they don't manage anything
    const open = from && (role === "manager" || /^\/(account|tenant)\b/.test(from)) ? from : START[role];
    return <Navigate to={open} replace />;
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const auth = supabase!.auth;
    setBusy(true);
    const { error } = mode === "in" ? await auth.signInWithPassword({ email, password })
      : mode === "up" ? await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/login` } })
      : mode === "forgot" ? await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login?reset=1` })
      : await auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(problem(error.code));
    // The same words whether or not the address has an account, so this can't be used to look people up
    if (mode === "up") setSent(`Check ${email} for a link to confirm your account.`);
    if (mode === "forgot") setSent(`If ${email} has an account, a reset link is on its way.`);
    if (mode === "new") { toast("Password saved."); navigate("/login", { replace: true }); }
  };

  return (
    <div className="wrap grid gap-10 py-6 lg:grid-cols-2 lg:gap-16">
      <img src={tower} alt="" className="hidden h-[36rem] w-full rounded-3xl object-cover lg:block" />
      <div className="max-w-md self-center py-6">
        <h1 className="font-display text-5xl leading-none">{TITLES[mode]}</h1>
        {sent ? (
          <div className="mt-6 space-y-6"><p className="text-lg" role="status">{sent}</p><Button variant="outline" className="h-11" onClick={() => { setSent(""); setMode("in"); }}>Back to sign in</Button></div>
        ) : (
          <>
            {mode === "up" && <p className="mt-4 text-muted-foreground">Already renting, buying or building with us? Use the email address you gave us, and your home or account appears once you confirm it. If you manage rented homes here, we charge commission on the rent you collect. The rate is on the Payments page.</p>}
            <form onSubmit={submit} className="mt-8 space-y-5">
              {mode !== "new" && <Field id="email" name="email" label="Email" type="email" autoComplete="email" required maxLength={120} />}
              {mode !== "forgot" && <Field key={mode} id="password" name="password" label={mode === "in" ? "Password" : "Password, at least 10 characters"} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={mode === "in" ? undefined : 10} maxLength={72} required />}
              <Button className="h-12 w-full text-base" disabled={busy}>{busy ? "One moment…" : BUTTONS[mode]}</Button>
            </form>
            {mode !== "new" && (
              <div className="mt-4 flex flex-wrap gap-x-6">
                {(["in", "up", "forgot"] as const).filter((m) => m !== mode).map((m) => <button key={m} type="button" className="min-h-11 underline underline-offset-4" onClick={() => setMode(m)}>{m === "forgot" ? "Forgot password?" : TITLES[m]}</button>)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
