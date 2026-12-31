import { useId, useRef, useState, type KeyboardEvent } from "react";
import { FileText, House, Landmark, MessageSquare, Search, Tag, User, UserRoundPlus, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePortfolio } from "@/hooks/use-portfolio";
import { search, type Found, type FoundKind } from "@/lib/search";

const ICON: Record<FoundKind, LucideIcon> = { page: FileText, home: House, tenant: User, rent: Wallet, message: MessageSquare, repair: Wrench, applicant: UserRoundPlus, sale: Tag, client: Landmark };

/** Finds a home, a person, a repair or a page by name. Tenants and clients only have pages to find. `inDialog` shows the results in place instead of floating over the page. */
const SearchBox = ({ pages, pagesOnly = false, inDialog = false, onDone, className = "" }: { pages: [to: string, label: string][]; pagesOnly?: boolean; inDialog?: boolean; onDone?: () => void; className?: string }) => {
  const { data, staff } = usePortfolio();
  const navigate = useNavigate();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const found = open ? search(data, pages, staff, typed) : [];
  const showing = open && !!typed.trim();

  const go = ({ to, find }: Found) => {
    setTyped("");
    setOpen(false);
    input.current?.blur();
    navigate(to, find ? { state: { find } } : undefined);
    onDone?.();
  };
  const press = (e: KeyboardEvent) => {
    if (e.key === "Escape" && showing) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (!found.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); }
    if (e.key === "Enter") { e.preventDefault(); go(found[at]); }
  };

  return (
    <div className={`relative ${className}`} role="search">
      <Search className="pointer-events-none absolute left-4 top-3.5 h-5 w-5" strokeWidth={1.75} aria-hidden />
      <input
        ref={input} type="text" role="combobox" aria-label={pagesOnly ? "Search pages" : "Search a code, home or person"} aria-expanded={showing} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={found.length ? `${id}-${at}` : undefined}
        autoComplete="off" autoFocus={inDialog} enterKeyHint="go" placeholder={pagesOnly ? "Search pages" : "Search a code, home or person"} value={typed}
        onChange={(e) => { setTyped(e.target.value); setAt(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={press}
        className="h-12 w-full rounded-full bg-background pl-12 pr-5 text-base placeholder:text-muted-foreground"
      />
      <div className={showing ? inDialog ? "mt-3" : "absolute inset-x-0 top-full z-50 mt-2 min-w-80 rounded-3xl border border-border bg-card p-2 shadow-card" : "hidden"}>
        <ul id={`${id}-list`} role="listbox" aria-label="Results">
          {found.map((f, i) => {
            const Icon = ICON[f.kind];
            return (
              // Holding the press keeps the field from closing the list before the click arrives
              <li key={`${f.kind}-${i}-${f.text}`} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => go(f)} className="flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 aria-selected:bg-background">
                <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0"><span className="block truncate font-semibold">{f.text}</span><span className="block truncate text-sm text-muted-foreground">{f.note}</span></span>
              </li>
            );
          })}
        </ul>
        <p role="status" className={found.length ? "sr-only" : "px-3 py-2.5"}>{!showing ? "" : found.length ? `${found.length} found` : `Nothing matches “${typed.trim()}”. ${pagesOnly ? "Try one word, such as papers." : "Try a person's name, a home or its code."}`}</p>
      </div>
    </div>
  );
};

export default SearchBox;
