import { BadgeCheck, Box, BrickWall, CircleUser, DraftingCompass, FileCheck2, FileText, HardHat, House, HousePlus, KeyRound, Landmark, LayoutDashboard, MapPinHouse, MessageSquare, Newspaper, Percent, PiggyBank, Scale, Smartphone, Tag, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { usePortfolio } from "@/hooks/use-portfolio";
import { ROLES, START, rolesOf, sideOf, type Role } from "@/lib/role";
import { supabase } from "@/lib/supabase";

type PageLink = [to: string, label: string];
const PUBLIC: PageLink[] = [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], ["/lawyers", "Lawyers"], ["/planner", "House planner"], ["/floor-plan", "Floor plan to 3D"], ["/directory", "Builders and agents"], ["/news", "News"]];
/** Also on phones under More, in the search and at the bottom of every page. The bar on top has no room for them. */
const EXTRA: PageLink[] = [["/build", "Build from abroad"], ["/stand", "House on your stand"]];
const OWNER: PageLink[] = [["/overview", "Dashboard"], ["/units", "Homes"], ["/applications", "Applicants"], ["/maintenance", "Repairs"], ["/payments", "Rent"], ["/messages", "Messages"]];
const STAFF: PageLink[] = [["/sales", "For sale"], ["/funds", "Clients' money"], ["/builds", "Building work"], ["/builders", "Builders"], ["/commission", "Commission"]];
const TENANT: PageLink[] = [["/tenant", "My home"], ["/tenant/rent", "Rent"], ["/tenant/repairs", "Repairs"], ["/tenant/messages", "Messages"]];
const CLIENT: PageLink[] = [["/account", "My account"]];
/** Five tabs at most on a phone, so each stays wide enough for a thumb. The rest go under More. */
const TABS: Record<Role, PageLink[]> = { owner: [OWNER[0], OWNER[1], OWNER[3], OWNER[4]], tenant: TENANT, client: [...CLIENT, PUBLIC[0], PUBLIC[2], PUBLIC[3]] };

export const ICONS: Record<string, LucideIcon> = {
  "/#homes": House, "/planner": DraftingCompass, "/floor-plan": Box, "/stand": Smartphone, "/build": HousePlus, "/builds": BrickWall, "/builders": BadgeCheck, "/directory": HardHat, "/login": CircleUser, "/overview": LayoutDashboard, "/units": KeyRound,
  "/applications": FileCheck2, "/maintenance": Wrench, "/payments": Wallet, "/messages": MessageSquare, "/buy": MapPinHouse, "/papers": FileText, "/news": Newspaper, "/lawyers": Scale, "/sales": Tag, "/funds": Landmark, "/commission": Percent, "/account": PiggyBank,
  "/tenant": House, "/tenant/rent": Wallet, "/tenant/repairs": Wrench, "/tenant/messages": MessageSquare,
};

/** The sides this person belongs to and the pages they can open, for every menu */
export const useLinks = () => {
  const { live, user, staff, data, home } = usePortfolio();
  const { pathname, hash } = useLocation();
  // The demo has no accounts, so every side can be tried
  const roles = live ? rolesOf({ staff, data, home, chosen: user?.user_metadata.side }) : ROLES;
  const here = sideOf(pathname);
  // Owners and tenants can ask for a client account too, and keep their own menu there
  const side = here && (!live || (here !== "client" && roles.includes(here))) ? here : roles[0];
  const alsoClient = live && side !== "client" && (side === "owner" || roles.includes("client") || here === "client");
  const groups: [title: string, links: PageLink[]][] = [
    ...(side === "owner" ? [["Homes", OWNER], ...(staff ? [["Company", STAFF]] : [])] : side === "tenant" ? [["Your home", TENANT]] : [["You", CLIENT]]) as [string, PageLink[]][],
    ...(alsoClient ? [["You", CLIENT]] as [string, PageLink[]][] : []),
  ];
  return {
    side,
    roles,
    /** The other sides they can go to */
    others: roles.filter((r) => r !== side),
    pages: PUBLIC,
    extra: EXTRA,
    groups,
    tabs: TABS[side],
    account: (!live ? ["/login", "Demo"] : user ? [START[roles[0]], "Account"] : ["/login", "Sign in"]) as PageLink,
    isHere: (to: string) => (to === "/#homes" ? (pathname === "/" && hash === "#homes") || pathname.startsWith("/tour/") : pathname === to || (to !== "/tenant" && pathname.startsWith(`${to}/`))),
  };
};

export const useSignOut = () => {
  const navigate = useNavigate();
  return async (to = "/") => {
    // This device only; other devices stay signed in
    const { error } = await supabase!.auth.signOut({ scope: "local" });
    if (error) return void toast.error("Couldn't sign out. Check your connection and try again.");
    navigate(to);
  };
};
