/** No vowels, so a code never spells a word, and no 0, 1 or L, which are easily misread */
const SIGNS = "23456789BCDFGHJKMNPQRSTVWXYZ";

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tight = (s: string) => s.replace(/[^a-z0-9 ]/g, "");

/** A short code for one property, such as MSA-4K7P: three letters of its name, then four random signs. It never changes. */
export const newCode = (name: string, taken: string[]): string => {
  const start = (plain(name).toUpperCase().replace(/[^A-Z]/g, "") + "HOM").slice(0, 3);
  const code = `${start}-${Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => SIGNS[n % SIGNS.length]).join("")}`;
  return taken.includes(code) ? newCode(name, taken) : code;
};

/** Whether these texts have every word typed. A code is also found without its dash. A number has to start one, so 2 finds 201 but not 12. */
export const matches = (typed: string, ...texts: (string | undefined)[]) => {
  const all = plain(texts.filter(Boolean).join(" "));
  const close = tight(all);
  return plain(typed).split(/\s+/).filter(Boolean).every((w) => /^\d+$/.test(w) ? new RegExp(`(^|[^a-z0-9])${w}`).test(all) : all.includes(w) || (!!tight(w) && close.includes(tight(w))));
};
