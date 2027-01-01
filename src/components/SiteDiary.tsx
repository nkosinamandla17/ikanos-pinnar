import { useState, type ReactNode } from "react";
import { MapPin, Play, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import SendButtons from "@/components/SendButtons";
import { Modal, Row, Rows, Section } from "@/components/kit";
import { Pictures } from "@/components/Picture";
import type { ClientAccount } from "@/lib/sales";
import { diaryOf, showTime, type Works } from "@/lib/works";
import { weekText } from "@/lib/week";

const FIRST = 4;
const link = "inline-flex min-h-12 items-center gap-1.5 underline underline-offset-4 lg:min-h-0";

/** What happened on the site, newest first. `to` is who the weekly summary usually goes to. */
const SiteDiary = ({ account, works, to, action }: { account: ClientAccount; works: Works; to?: string; action?: ReactNode }) => {
  const [all, setAll] = useState(false);
  const [sending, setSending] = useState(false);
  const list = diaryOf(works, account.id);
  const text = weekText(account, works);
  return (
    <Section title="Site diary" note="Every line shows when it was saved, and can't be changed afterwards." action={<div className="flex flex-wrap gap-2">{list.length > 0 && <Button variant="outline" className="h-11" onClick={() => setSending(true)}>Send this week's summary</Button>}{action}</div>}>
      <Rows>
        {(all ? list : list.slice(0, FIRST)).map((u) => (
          <Row key={u.id} className="md:grid-cols-[11rem_minmax(0,1fr)] md:items-start">
            <div className="text-muted-foreground">
              <p>{showTime(u.at)}</p>
              {u.workers > 0 && <p className="flex items-center gap-1.5"><Users className="h-4 w-4" aria-hidden />{u.workers} {u.workers === 1 ? "person" : "people"} at work</p>}
            </div>
            <div className="min-w-0">
              <p className="whitespace-pre-line text-lg">{u.note}</p>
              {u.materials && <p className="mt-1 text-muted-foreground">Materials used: {u.materials}</p>}
              {(u.video || u.spot) && (
                <p className="flex flex-wrap gap-x-5">
                  {u.video && <a className={link} href={u.video} target="_blank" rel="noreferrer"><Play className="h-4 w-4" aria-hidden />Watch the video</a>}
                  {u.spot && <a className={link} href={`https://www.openstreetmap.org/?mlat=${u.spot.lat}&mlon=${u.spot.lng}#map=17/${u.spot.lat}/${u.spot.lng}`} target="_blank" rel="noreferrer"><MapPin className="h-4 w-4" aria-hidden />Where it was written, within {u.spot.within} m</a>}
                </p>
              )}
              <Pictures ids={u.photos} alt={`The site on ${showTime(u.at)}`} />
            </div>
          </Row>
        ))}
        {!list.length && <Row>Nothing written yet. Notes and photos from the site show here.</Row>}
      </Rows>
      {list.length > FIRST && <Button variant="outline" className="mt-4 h-11" onClick={() => setAll(!all)}>{all ? "Show the newest only" : `Show all ${list.length}`}</Button>}
      {sending && (
        <Modal title="This week's summary" note="Send it to family, or to whoever follows the build. It has no amounts in it." onClose={() => setSending(false)}>
          <p className="max-h-[45vh] overflow-y-auto whitespace-pre-line rounded-xl bg-muted p-4" tabIndex={0}>{text}</p>
          <SendButtons subject={`${account.title}: this week on the site`} text={text} to={to} />
        </Modal>
      )}
    </Section>
  );
};

export default SiteDiary;
