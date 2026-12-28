import { lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import Layout, { SignedIn } from "@/components/Layout";
import StaffOnly from "@/components/StaffOnly";
import { PortfolioProvider } from "@/hooks/use-portfolio";
import Landing from "./pages/Landing";
import NotFound from "./pages/NotFound";

// Each page's code loads when it is opened, which keeps the first visit small on mobile data
const Account = lazy(() => import("./pages/Account"));
const Applications = lazy(() => import("./pages/Applications"));
const Buy = lazy(() => import("./pages/Buy"));
const Funds = lazy(() => import("./pages/Funds"));
const Index = lazy(() => import("./pages/Index"));
const Lawyers = lazy(() => import("./pages/Lawyers"));
const Login = lazy(() => import("./pages/Login"));
const Maintenance = lazy(() => import("./pages/Maintenance"));
const Messages = lazy(() => import("./pages/Messages"));
const News = lazy(() => import("./pages/News"));
const Overview = lazy(() => import("./pages/Overview"));
const Papers = lazy(() => import("./pages/Papers"));
const Payments = lazy(() => import("./pages/Payments"));
const Property = lazy(() => import("./pages/Property"));
const Sales = lazy(() => import("./pages/Sales"));
const Tenant = lazy(() => import("./pages/Tenant"));
const Units = lazy(() => import("./pages/Units"));
const NewsPost = lazy(() => import("./pages/News").then((m) => ({ default: m.NewsPost })));
const Directory = lazy(() => import("@/components/Directory"));
const Tour = lazy(() => import("./pages/Tour"));

const App = () => (
  <PortfolioProvider>
    <Toaster theme="light" />
    {/* No transitions: the search boxes on Buy are kept in the address, and typing has to show at once */}
    <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/buy" element={<Buy />} />
          <Route path="/buy/:saleId" element={<Property />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:postId" element={<NewsPost />} />
          <Route path="/papers" element={<Papers />} />
          <Route path="/lawyers" element={<Lawyers />} />
          <Route path="/planner" element={<Index />} />
          <Route path="/directory" element={<Directory title="h1" />} />
          <Route path="/tour/:unitId" element={<Tour />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<Layout app />}>
          <Route element={<SignedIn />}>
            <Route path="/overview" element={<Overview />} />
            <Route path="/units" element={<Units />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/maintenance" element={<Maintenance />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/sales" element={<StaffOnly><Sales /></StaffOnly>} />
            <Route path="/funds" element={<StaffOnly><Funds /></StaffOnly>} />
            <Route path="/account" element={<Account />} />
            <Route path="/tenant" element={<Tenant />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  </PortfolioProvider>
);

export default App;
