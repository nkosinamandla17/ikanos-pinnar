import type { ReactNode } from "react";
import { PageHead } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";

/** The database refuses everyone else anyway. This explains why the page would be empty. */
const StaffOnly = ({ children }: { children: ReactNode }) =>
  usePortfolio().staff ? <>{children}</> : <PageHead title="For company staff">Your account can't sell property, look after client money or see commission. Ask the person who runs the database to add you as staff.</PageHead>;

export default StaffOnly;
