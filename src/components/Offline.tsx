import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { usePortfolio } from "@/hooks/use-portfolio";

const watch = (changed: () => void) => {
  addEventListener("online", changed);
  addEventListener("offline", changed);
  return () => { removeEventListener("online", changed); removeEventListener("offline", changed); };
};

/** Says what still works while there is no internet */
const Offline = () => {
  const { live } = usePortfolio();
  const online = useSyncExternalStore(watch, () => navigator.onLine, () => true);
  return (
    <div role="status">
      {!online && <p className="wrap flex items-center gap-3 py-2"><WifiOff className="h-5 w-5 shrink-0" aria-hidden /><span><strong>No internet.</strong> The house planner and the pages you opened before still work.{live && " Your account can't save anything until you're connected again."}</span></p>}
    </div>
  );
};

export default Offline;
