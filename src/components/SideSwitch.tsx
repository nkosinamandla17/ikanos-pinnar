import { Link, useNavigate } from "react-router-dom";
import { useLinks } from "@/hooks/use-links";
import { usePortfolio } from "@/hooks/use-portfolio";
import { START, type Role } from "@/lib/role";

const GO: Record<Role, string> = { owner: "Go to my properties", tenant: "Go to the home I rent", client: "Go to my client account", trade: "Go to my portfolio" };
const TRY: Record<Role, string> = { owner: "See the property owner's side", tenant: "See the tenant's side", client: "See the side for building from abroad", trade: "See the service provider's side" };

/** The way from one side to another, for someone who has more than one. In the demo everyone does. */
const SideSwitch = ({ className, onGo }: { className: string; onGo: () => void }) => {
  const { live, user, takeSide } = usePortfolio();
  const { others, roles } = useLinks();
  const navigate = useNavigate();
  const own = async () => {
    if (!await takeSide("owner")) return;
    onGo();
    navigate(START.owner);
  };
  return (
    <>
      {others.map((r) => <li key={r}><Link to={START[r]} onClick={onGo} className={className}>{(live ? GO : TRY)[r]}</Link></li>)}
      {user && !roles.includes("owner") && <li><button type="button" onClick={own} className={className}>I own a property to rent out</button></li>}
    </>
  );
};

export default SideSwitch;
