import { Copy, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy";

const send = "h-11 max-sm:px-2 max-sm:[&_svg]:hidden";

/** Opens the person's own email or WhatsApp with the text ready. They choose who gets it: we send nothing ourselves. */
const SendButtons = ({ subject, text, to = "" }: { subject: string; text: string; to?: string }) => (
  <div className="actions">
    <Button asChild variant="outline" className={send}><a href={`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}><Mail /> Email</a></Button>
    <Button asChild variant="outline" className={send}><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>
    <Button className={send} onClick={() => copyText(text, "Copied. Paste it into a message.")}><Copy /> Copy</Button>
  </div>
);

export default SendButtons;
