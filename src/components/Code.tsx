import { Copy } from "lucide-react";
import { copyText } from "@/lib/copy";

const look = "whitespace-nowrap rounded-md bg-muted px-1.5 py-0.5 text-sm font-semibold tabular-nums tracking-wide text-foreground";

/** A property's code, beside its name */
const Code = ({ children }: { children: string | undefined }) => (children ? <span className={`inline-block ${look}`}>{children}</span> : null);

/** The same, copied with a tap */
export const CopyCode = ({ code, home }: { code: string; home: string }) => (
  <button type="button" aria-label={`${code}, the code of ${home}. Copy it`} onClick={() => copyText(code, `${code} copied.`)} className="group inline-flex min-h-12 items-center lg:min-h-8">
    <span className={`inline-flex items-center gap-1.5 ${look} group-hover:bg-secondary group-hover:text-secondary-foreground`}>{code}<Copy className="h-3.5 w-3.5" aria-hidden /></span>
  </button>
);

export default Code;
