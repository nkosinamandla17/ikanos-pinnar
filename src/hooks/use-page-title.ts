import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "Ikanós Pinnâh";
const HOME = "Buy, rent or build a home in Zimbabwe";
const TITLES: Record<string, string> = {
  login: "Sign in", buy: "Houses and stands for sale", news: "Property news", papers: "Papers for buying, building and changing ownership",
  lawyers: "Property lawyers", planner: "House planner", directory: "Builders, suppliers and agents", tour: "3D tour",
  overview: "Overview", units: "Units", applications: "Applications", maintenance: "Maintenance", payments: "Payments", messages: "Messages",
  sales: "Property for sale", funds: "Client funds", account: "My account", tenant: "My home",
};

/** Names the browser tab after the section. A layout effect, so a page's own name below comes after it. */
export const useSectionTitle = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const section = pathname.split("/")[1];
    document.title = !section ? `${SITE}: ${HOME}` : `${TITLES[section] ?? "Page not found"} - ${SITE}`;
  }, [pathname]);
};

/** For pages about one thing, such as a property. Undefined while it loads. */
export const usePageTitle = (name: string | undefined) => {
  useEffect(() => { if (name) document.title = `${name} - ${SITE}`; }, [name]);
};
