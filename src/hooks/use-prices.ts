import { isOwnPrices, type OwnPrices } from "@/lib/prices";
import { useStored } from "@/hooks/use-stored";

/** Prices someone typed in from their own supplier, kept in this browser */
export const usePrices = () => useStored<OwnPrices>("ikainos-prices-1", {}, isOwnPrices);
