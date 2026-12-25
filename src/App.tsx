import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import Directory from "@/components/Directory";
import Layout, { SignedIn } from "@/components/Layout";
import StaffOnly from "@/components/StaffOnly";
import { PortfolioProvider } from "@/hooks/use-portfolio";
import Account from "./pages/Account";
import Applications from "./pages/Applications";
import Buy from "./pages/Buy";
import Funds from "./pages/Funds";
import Landing from "./pages/Landing";
import Lawyers from "./pages/Lawyers";
import Login from "./pages/Login";
import Messages from "./pages/Messages";
import Index from "./pages/Index";
import Maintenance from "./pages/Maintenance";
import News, { NewsPost } from "./pages/News";
import NotFound from "./pages/NotFound";
import Overview from "./pages/Overview";
import Papers from "./pages/Papers";
import Payments from "./pages/Payments";
import Property from "./pages/Property";
import Sales from "./pages/Sales";
import Tenant from "./pages/Tenant";
import Units from "./pages/Units";

// The 3D library is large, so it loads only when a tour is opened
const Tour = lazy(() => import("./pages/Tour"));

const App = () => (
  <PortfolioProvider>
    <Toaster theme="light" />
    <BrowserRouter>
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
          <Route path="/tour/:unitId" element={<Suspense fallback={<p className="wrap py-20 text-lg">Loading the tour…</p>}><Tour /></Suspense>} />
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
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </PortfolioProvider>
);

export default App;
