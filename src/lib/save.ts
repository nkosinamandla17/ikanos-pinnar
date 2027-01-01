import { csv } from "@/lib/property";

/** Saves rows as a file that opens in Excel */
export const saveSheet = (name: string, rows: (string | number)[][]) => {
  const url = URL.createObjectURL(new Blob(["\ufeff", csv(rows)], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
