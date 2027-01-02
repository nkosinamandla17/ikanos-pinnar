import { Suspense, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import Layout, { SideOnly, SignedIn } from "@/components/Layout";
import StaffOnly from "@/components/StaffOnly";
import { PortfolioProvider } from "@/hooks/use-portfolio";
import { page } from "@/lib/pages";
import Landing from "./pages/Landing";
import NotFound from "./pages/NotFound";

const Login = page("/login", () => import("./pages/Login"));
const Join = page("/join", () => import("./pages/Join"));
const Buy = page("/buy", () => import("./pages/Buy"));
const Property = page("/buy/:saleId", () => import("./pages/Property"));
const News = page("/news", () => import("./pages/News"));
const NewsPost = page("/news/:postId", () => import("./pages/News").then((m) => ({ default: m.NewsPost })));
const Papers = page("/papers", () => import("./pages/Papers"));
const Lawyers = page("/lawyers", () => import("./pages/Lawyers"));
const Index = page("/planner", () => import("./pages/Index"));
const FloorPlan = page("/floor-plan", () => import("./pages/FloorPlan"));
const Stand = page("/stand", () => import("./pages/Stand"));
const HousePicture = page("/house-from-picture", () => import("./pages/HousePicture"));
const StandPlan = page("/plan-your-stand", () => import("./pages/StandPlan"));
const Build = page("/build", () => import("./pages/Build"));
const Directory = page("/directory", () => import("./pages/Companies"));
const BuilderProfile = page("/directory/:builderId", () => import("./pages/BuilderProfile"));
const Providers = page("/service-providers", () => import("./pages/Providers"));
const Provider = page("/service-providers/:tradeId", () => import("./pages/Provider"));
const Tour = page("/tour/:unitId", () => import("./pages/Tour"));
const Overview = page("/overview", () => import("./pages/Overview"));
const Units = page("/units", () => import("./pages/Units"));
const Applications = page("/applications", () => import("./pages/Applications"));
const Maintenance = page("/maintenance", () => import("./pages/Maintenance"));
const Payments = page("/payments", () => import("./pages/Payments"));
const Messages = page("/messages", () => import("./pages/Messages"));
const Sales = page("/sales", () => import("./pages/Sales"));
const Funds = page("/funds", () => import("./pages/Funds"));
const Builds = page("/builds", () => import("./pages/Builds"));
const Builders = page("/builders", () => import("./pages/Builders"));
const Commission = page("/commission", () => import("./pages/Commission"));
const Account = page("/account", () => import("./pages/Account"));
const Tenant = page(["/tenant", "/tenant/:part"], () => import("./pages/Tenant"));
const Portfolio = page(["/portfolio", "/portfolio/:part"], () => import("./pages/Portfolio"));
const Portfolios = page(["/portfolios", "/portfolios/:tradeId"], () => import("./pages/Portfolios"));
/** The menu and top bar of the account pages, which visitors never need to load */
const AppLayout = page(["/overview", "/units", "/applications", "/maintenance", "/payments", "/messages", "/sales", "/funds", "/builds", "/builders", "/commission", "/account", "/tenant", "/tenant/:part", "/portfolio", "/portfolio/:part", "/portfolios", "/portfolios/:tradeId"], () => import("./components/AppLayout"));

/** `router` differs: the browser's own in main.tsx, a fixed address when pages are built in entry-server.tsx. New pages also go in vercel.json, and private ones in lib/role.ts. */
const App = ({ router }: { router: (routes: ReactNode) => ReactNode }) => (
  <PortfolioProvider>
    <Toaster theme="light" />
    {router(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/join" element={<Join />} />
          <Route path="/buy" element={<Buy />} />
          <Route path="/buy/:saleId" element={<Property />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:postId" element={<NewsPost />} />
          <Route path="/papers" element={<Papers />} />
          <Route path="/lawyers" element={<Lawyers />} />
          <Route path="/planner" element={<Index />} />
          <Route path="/floor-plan" element={<FloorPlan />} />
          <Route path="/stand" element={<Stand />} />
          <Route path="/house-from-picture" element={<HousePicture />} />
          <Route path="/plan-your-stand" element={<StandPlan />} />
          <Route path="/build" element={<Build />} />
          <Route path="/directory" element={<Directory />} />
          <Route path="/directory/:builderId" element={<BuilderProfile />} />
          <Route path="/service-providers" element={<Providers />} />
          <Route path="/service-providers/:tradeId" element={<Provider />} />
          <Route path="/tour/:unitId" element={<Tour />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<Suspense fallback={<p className="wrap py-20 text-lg" role="status">Loading…</p>}><AppLayout /></Suspense>}>
          <Route element={<SignedIn />}>
            <Route element={<SideOnly side="owner" />}>
              <Route path="/overview" element={<Overview />} />
              <Route path="/units" element={<Units />} />
              <Route path="/applications" element={<Applications />} />
              <Route path="/maintenance" element={<Maintenance />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/sales" element={<StaffOnly><Sales /></StaffOnly>} />
              <Route path="/funds" element={<StaffOnly><Funds /></StaffOnly>} />
              <Route path="/builds" element={<StaffOnly><Builds /></StaffOnly>} />
              <Route path="/builders" element={<StaffOnly><Builders /></StaffOnly>} />
              <Route path="/portfolios/:tradeId?" element={<StaffOnly><Portfolios /></StaffOnly>} />
              <Route path="/commission" element={<StaffOnly><Commission /></StaffOnly>} />
            </Route>
            <Route element={<SideOnly side="tenant" />}>
              <Route path="/tenant/:part?" element={<Tenant />} />
            </Route>
            <Route path="/account" element={<Account />} />
            <Route path="/portfolio/:part?" element={<Portfolio />} />
          </Route>
        </Route>
      </Routes>,
    )}
  </PortfolioProvider>
);

export default App;
