import { Box, CircleUser, DraftingCompass, FileCheck2, FileText, HardHat, House, KeyRound, Landmark, LayoutDashboard, MapPinHouse, MessageSquare, Newspaper, Percent, PiggyBank, Scale, Tag, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { usePortfolio } from "@/hooks/use-portfolio";
import { START, roleOf } from "@/lib/role";
import { supabase } from "@/lib/supabase";

type PageLink = [to: string, label: string];
const PUBLIC: PageLink[] = [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], ["/lawyers", "Lawyers"], ["/planner", "House planner"], ["/floor-plan", "Floor plan to 3D"], ["/directory", "Builders and agents"], ["/news", "News"]];
const MANAGER: PageLink[] = [["/overview", "Dashboard"], ["/units", "Homes"], ["/applications", "Applicants"], ["/maintenance", "Repairs"], ["/payments", "Rent"], ["/messages", "Messages"]];
const STAFF: PageLink[] = [["/sales", "For sale"], ["/funds", "Clients' money"], ["/commission", "Commission"]];
export const ICONS: Record<string, LucideIcon> = {
  "/#homes": House, "/planner": DraftingCompass, "/floor-plan": Box, "/directory": HardHat, "/login": CircleUser, "/overview": LayoutDashboard, "/units": KeyRound,
  "/applications": FileCheck2, "/maintenance": Wrench, "/payments": Wallet, "/messages": MessageSquare, "/tenant": CircleUser, "/buy": MapPinHouse, "/papers": FileText, "/news": Newspaper, "/lawyers": Scale, "/sales": Tag, "/funds": Landmark, "/commission": Percent, "/account": PiggyBank,
};

/** The pages this person can open, for every menu */
export const useLinks = () => {
  const { live, user, staff, data, home } = usePortfolio();
  const { pathname, hash } = useLocation();
  // Signed-in tenants and clients with nothing to manage don't need the manager's pages
  const role = live ? roleOf({ staff, data, home }) : "manager";
  const own: PageLink[] = [...(!live || home.leases.length ? [["/tenant", live ? "My home" : "Tenant view"] as PageLink] : []), ["/account", live ? "My account" : "Client view"]];
  return {
    role,
    pages: PUBLIC,
    manager: role === "manager" ? MANAGER : [],
    company: staff ? STAFF : [],
    own,
    account: (!live ? ["/overview", "Demo"] : user ? [START[role], "Account"] : ["/login", "Sign in"]) as PageLink,
    isHere: (to: string) => (to === "/#homes" ? (pathname === "/" && hash === "#homes") || pathname.startsWith("/tour/") : pathname === to || pathname.startsWith(`${to}/`)),
  };
};

export const useSignOut = () => {
  const navigate = useNavigate();
  return async () => {
    // This device only; other devices stay signed in
    const { error } = await supabase!.auth.signOut({ scope: "local" });
    if (error) return void toast.error("Couldn't sign out. Check your connection and try again.");
    navigate("/");
  };
};
