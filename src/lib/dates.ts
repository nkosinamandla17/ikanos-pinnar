/** Dates are kept as local "YYYY-MM-DD" text, so they sort and compare as strings. */
const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());

const parse = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (day: string, n: number) => {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return iso(d);
};

/** Keeps to the end of the month when the target month is shorter */
export const addMonths = (day: string, n: number) => {
  const d = parse(day);
  const date = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};

export const daysBetween = (from: string, to: string) =>
  Math.round((parse(to).getTime() - parse(from).getTime()) / 86400000);

export const monthOf = (day: string) => day.slice(0, 7);

export const showDate = (day: string) =>
  parse(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const showMonth = (month: string, style: "short" | "long" = "long") =>
  parse(`${month}-01`).toLocaleDateString("en-GB", style === "long" ? { month: "long", year: "numeric" } : { month: "short" });

export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
