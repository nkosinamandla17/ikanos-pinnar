import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/kit";
import type { Role } from "@/lib/role";
import { supabase } from "@/lib/supabase";

export type AuthMode = "in" | "up" | "forgot" | "new";
const LINKS = { in: "Sign in", up: "Create an account", forgot: "Forgot password?" };
const BUTTONS = { in: "Sign in", up: "Create account", forgot: "Email me a link", new: "Save password" };

const problem = (code?: string) => ({
  invalid_credentials: "That email and password don't match. Try again, or reset your password.",
  email_not_confirmed: "Confirm your email first. Look for our message in your inbox.",
  weak_password: "Choose a longer or less common password.",
  over_email_send_rate_limit: "Too many emails were sent just now. Wait a while and try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  same_password: "Choose a password you haven't used here before.",
}[code ?? ""] ?? "That didn't work. Check your connection and try again.");

/** Signing in, making an account and resetting a password. `side` and `invite` are kept with a new account, for when its email is confirmed. */
const AuthForm = ({ mode, onMode, side, trade, invite }: { mode: AuthMode; onMode: (m: AuthMode) => void; side: Role; /** Which kind of account a service provider gets */ trade?: string; invite?: string }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const auth = supabase!.auth;
    setBusy(true);
    const { error } = mode === "in" ? await auth.signInWithPassword({ email, password })
      : mode === "up" ? await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/login`, data: { side, trade, invite } } })
      : mode === "forgot" ? await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login?reset=1` })
      : await auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(problem(error.code));
    // The same words whether or not the address has an account, so this can't be used to look people up
    if (mode === "up") setSent(`Check ${email} for a link to confirm your account.${invite ? " After that, you can open your home." : ""}`);
    if (mode === "forgot") setSent(`If ${email} has an account, a reset link is on its way.${invite ? " Once you have a new password, open your invitation again." : ""}`);
    if (mode === "new") { toast("Password saved."); navigate("/login", { replace: true }); }
  };

  if (sent) return <div className="mt-6 space-y-6"><p className="text-lg" role="status">{sent}</p><Button variant="outline" className="h-11" onClick={() => { setSent(""); onMode("in"); }}>Back to sign in</Button></div>;
  return (
    <>
      <form onSubmit={submit} className="mt-8 space-y-5">
        {mode !== "new" && <Field id="email" name="email" label="Email" type="email" autoComplete="email" required maxLength={120} />}
        {mode !== "forgot" && <Field key={mode} id="password" name="password" label={mode === "in" ? "Password" : "Password, at least 10 characters"} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={mode === "in" ? undefined : 10} maxLength={72} required />}
        <Button className="h-12 w-full text-base" disabled={busy}>{busy ? "One moment…" : BUTTONS[mode]}</Button>
      </form>
      {mode !== "new" && (
        <div className="mt-4 flex flex-wrap gap-x-6">
          {(["in", "up", "forgot"] as const).filter((m) => m !== mode).map((m) => <button key={m} type="button" className="min-h-12 underline underline-offset-4" onClick={() => onMode(m)}>{LINKS[m]}</button>)}
        </div>
      )}
    </>
  );
};

export default AuthForm;
