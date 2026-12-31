import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/kit";

interface FiltersProps {
  /** The fields. Both copies can be on the page, so each puts `id` before its own ids and names. */
  children: (id: string) => ReactNode;
  /** What the button at the bottom says, such as "Search and filter" */
  label: string;
  /** How many are set */
  set: number;
  /** What there is to see now, such as "5 properties" */
  result: string;
  onClear: () => void;
  /** Beside a more important action */
  quiet?: boolean;
}

/** The phone's way to the fields, for a page's row of actions at the bottom */
export const FilterButton = ({ children, label, set, result, onClear, quiet }: FiltersProps) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={quiet ? "outline" : "default"} className="lg:hidden" aria-haspopup="dialog" onClick={() => setOpen(true)}><Search /> {label}{set > 0 && ` (${set})`}</Button>
      {open && (
        <Modal title={label} onClose={() => setOpen(false)}>
          <div className="space-y-4">{children("sheet-")}</div>
          <div className="actions"><Button variant="outline" disabled={!set} onClick={onClear}>Clear</Button><Button onClick={() => setOpen(false)}>See {result}</Button></div>
        </Modal>
      )}
    </>
  );
};

/** Ways to narrow a list. On a phone they open from a button within the thumb's reach, wherever the page is scrolled to. */
const Filters = ({ className, ...rest }: FiltersProps & { className: string }) => (
  <>
    <div className={`max-lg:hidden ${className}`}>{rest.children("")}</div>
    <div className="dock lg:hidden"><FilterButton {...rest} /></div>
  </>
);

export default Filters;
