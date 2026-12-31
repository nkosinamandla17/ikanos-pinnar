import type { InputHTMLAttributes, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePullDown } from "@/hooks/use-pull-down";
import { cn } from "@/lib/utils";

export const PageHead = ({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
    <div className="wrap flex flex-wrap items-end justify-between gap-6 pb-8 pt-6 lg:pb-10 lg:pt-12">
      <div>
        <h1 className="max-w-[24ch] font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none">{title}</h1>
        {children && <p className="mt-3 max-w-[62ch] text-lg text-muted-foreground">{children}</p>}
      </div>
      {action && <div className="dock">{action}</div>}
    </div>
);

export const Section = ({ title, note, action, className, children }: { title: string; note?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) => (
  <section className={className}>
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-3xl leading-none">{title}</h2>
        {note && <p className="mt-2 max-w-[70ch] text-muted-foreground">{note}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

export const TONES = {
  neutral: "bg-muted text-foreground",
  good: "bg-[#dcefdf] text-[#14532d]",
  warn: "bg-[#fde9c4] text-[#6b3d00]",
  bad: "bg-[#fbdcd8] text-[#8a1c12]",
};
export type Tone = keyof typeof TONES;

export const Tag = ({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold", TONES[tone])}>{children}</span>
);

export const Rows = ({ children }: { children: ReactNode }) => <ul className="rounded-3xl bg-card px-5 py-1 sm:px-7">{children}</ul>;
export const Row = ({ className, children }: { className?: string; children: ReactNode }) => (
  <li className={cn("grid gap-x-8 gap-y-3 border-b border-border py-4 last:border-b-0 md:items-center", className)}>{children}</li>
);

export const Field = ({ id, label, ...input }: { id: string; label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} className="h-11 bg-card text-base" {...input} />
  </div>
);

export const SelectField = ({ id, label, value, onChange, children, className }: { id: string; label: string; value: string; onChange: (v: string) => void; children: ReactNode; className?: string }) => (
  <div className={cn("space-y-1.5", className)}>
    <Label htmlFor={id}>{label}</Label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full rounded-md border lg:h-11 border-input bg-card px-3 text-base text-foreground">{children}</select>
  </div>
);

/** On a phone it rises from the bottom, and closes with a pull down or with a button at the bottom, where the thumb is */
export const Modal = ({ title, note, onClose, children }: { title: string; note?: ReactNode; onClose: () => void; children: ReactNode }) => (
  <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent ref={usePullDown(onClose)} className="sheet overscroll-contain outline-none max-h-[92vh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg" {...(note ? {} : { "aria-describedby": undefined })}
      // On a phone, focusing the first field would throw the keyboard up before anyone has read the form
      onOpenAutoFocus={(e) => { if (matchMedia("(pointer: coarse)").matches) { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); } }}>
      <span aria-hidden className="grip absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-foreground/25 lg:hidden" />
      <DialogHeader className="grip text-left">
        <DialogTitle className="pr-8 font-display text-3xl">{title}</DialogTitle>
        {note && <DialogDescription>{note}</DialogDescription>}
      </DialogHeader>
      {children}
      <div className="actions only-close lg:hidden"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </DialogContent>
  </Dialog>
);
