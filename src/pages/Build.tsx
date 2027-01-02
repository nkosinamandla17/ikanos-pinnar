import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import MoneyHolder from "@/components/MoneyHolder";
import { PageHead, Section } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { OBJECT_DAYS } from "@/lib/works";

const link = "inline-block font-semibold underline underline-offset-4 max-lg:py-3";

const STEPS = [
  ["You agree to every stage first", "Foundation, floor slab, walls, roof and so on. Each stage says what will be finished, by which day, what it costs in US dollars and what must be shown before it is paid. If anything changes, we ask you again."],
  ["The builder builds, and you follow it", "The site diary has photos with the time and place, how many people worked and which materials were used. You can send a weekly summary to family on WhatsApp or by email."],
  ["Someone else inspects it", "When a stage is finished, we send an inspector who doesn't work for the builder. They measure, take photos and compare the walls, openings and levels with your plan. It passes, passes with things to put right, or doesn't pass."],
  ["You say yes, or you don't", "Only a stage that passed can be paid. You see the inspection, then approve the payment or decline it. Without your yes, nothing is paid."],
] as const;

const OBJECT = [
  [`You have ${OBJECT_DAYS} days`, `Count from the day the inspection is recorded. Until then, and as long as the stage isn't paid, you can say that you don't agree with it.`],
  ["The money stays where it is", "While your objection is open, nobody can approve or pay that stage. The website blocks it, for us too."],
  ["Someone else looks again", "We send a different inspector. If they find work to put right, the stage goes back to the builder and is inspected again."],
  ["Then a mediator", "Still not settled? You and the builder choose a mediator together, for example through the Commercial Arbitration Centre in Harare. The money waits until you close the objection. You can go to a lawyer or a court at any time."],
] as const;

const ASK = [
  "Which bank or company holds the money, and in whose name is the account?",
  "Is it kept apart from your own money, and who can sign for it?",
  "Who licenses you to hold money for other people? The Reserve Bank of Zimbabwe licenses banks and payment companies.",
  "What happens to my money if your company closes?",
  "Will I get the bank's own statement every month, and not only yours?",
];

const Numbered = ({ items }: { items: readonly (readonly [string, string])[] }) => (
  <ol className="grid gap-x-12 gap-y-8 md:grid-cols-2">
    {items.map(([title, text], i) => (
      <li key={title} className="flex gap-5">
        <p aria-hidden className="w-8 shrink-0 font-display text-4xl leading-none text-steel">{i + 1}</p>
        <div><h3 className="font-display text-2xl leading-tight">{title}</h3><p className="mt-2 max-w-[52ch] text-muted-foreground">{text}</p></div>
      </li>
    ))}
  </ol>
);

/** How building for clients abroad works, in the same rules that the website keeps to (lib/works.ts) */
const Build = () => {
  const { live } = usePortfolio();
  return (
    <>
      <PageHead title="Build in Zimbabwe while you live abroad" action={<Button asChild size="lg"><Link to="/account">{live ? "Ask for an account" : "See an example account"} <ArrowRight /></Link></Button>}>
        You pay for finished stages, not for promises. Every stage is inspected by someone who isn't the builder, and nothing is paid until you say yes.
      </PageHead>
      <div className="wrap space-y-16 pb-14">
        <Section title="How it works"><Numbered items={STEPS} /></Section>

        <section aria-labelledby="holder" className="grid gap-8 rounded-[2rem] bg-card p-6 sm:p-10 lg:grid-cols-2 lg:gap-14">
          <div><h2 id="holder" className="mb-4 font-display text-3xl leading-none">Who holds your money</h2><MoneyHolder /></div>
          <div>
            <h3 className="font-display text-2xl leading-tight">Ask this before you send money to anyone</h3>
            <ul className="mt-3 max-w-[60ch] list-disc space-y-2 pl-5">{ASK.map((q) => <li key={q}>{q}</li>)}</ul>
          </div>
        </section>

        <Section title="If you don't agree with an inspection"><Numbered items={OBJECT} /></Section>

        <Section title="Who builds, and who inspects">
          <div className="max-w-[70ch] space-y-3 text-lg">
            <p>For a builder we record five checks: the owner's ID, the company's registration, calls to past clients, a visit to finished work and their membership of a builders' association. Each check shows its date. A builder without checks is marked "Not checked by us". <Link to="/directory" className={link}>See the builders</Link></p>
            <p>We choose the inspector and we pay them. The builder doesn't. You see their name, profession and registration number before they come.</p>
          </div>
        </Section>

        <section aria-labelledby="limits" className="rounded-[2rem] bg-secondary p-6 text-secondary-foreground sm:p-10">
          <h2 id="limits" className="font-display text-3xl leading-none">What this can't do</h2>
          <ul className="mt-4 max-w-[70ch] list-disc space-y-2 pl-5 text-lg">
            <li>A plan or a price made on this website is preliminary. An architect registered in Zimbabwe has to sign the plan, and the council has to approve it, before anyone builds.</li>
            <li>Sometimes materials have to be bought before a stage is finished. We ask you for that too, and we mark it clearly as money for something nobody has inspected yet.</li>
            <li>An inspector sees what can be seen on that day. An inspection is not a guarantee against every fault.</li>
          </ul>
        </section>

        <Section title="Start here">
          <ul className="grid gap-x-12 gap-y-2 text-lg sm:grid-cols-2">
            {[["/papers", "Which papers you need before you build"], ["/plan-your-stand", "Find out what fits on your stand"], ["/house-from-picture", "Start from a picture of a house you like"], ["/planner", "Plan the house and see what it costs"], ["/floor-plan", "Turn your own floor plan into a 3D house"], ["/stand", "See the house on your stand, full size"]].map(([to, label]) => <li key={to}><Link to={to} className="inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4">{label}<ArrowRight className="h-4 w-4" aria-hidden /></Link></li>)}
          </ul>
        </Section>
      </div>
    </>
  );
};

export default Build;
