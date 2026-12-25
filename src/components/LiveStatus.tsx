import { usePortfolio } from "@/hooks/use-portfolio";

/** Says whether changes show at once. Balances look the same either way, so people need to be told. */
const LiveStatus = () => {
  const { instant } = usePortfolio();
  return (
    <p className="flex items-center gap-2.5" role="status">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${instant ? "bg-[#1f7a3d]" : "bg-[#b45f06]"}`} aria-hidden />
      {instant ? "Live. Changes show here at once." : "Reconnecting. Until then, this page checks for changes every 20 seconds."}
    </p>
  );
};

export default LiveStatus;
