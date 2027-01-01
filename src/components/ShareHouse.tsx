import SendButtons from "@/components/SendButtons";
import { Field, Modal } from "@/components/kit";
import { standLink } from "@/lib/share-house";

/** Helps someone send the house to a person who can go to the stand. The house travels inside the link. */
const ShareHouse = ({ code, onClose }: { code: string; onClose: () => void }) => {
  const link = standLink(code);
  const text = `This is the house for our stand. Open the link on your phone while you stand there, and you can see it at full size on the ground:\n\n${link}`;
  return (
    <Modal title="Send this house" note="Send it to someone who can go to the stand. They open the link there and see the house at full size. They don't need an app or an account." onClose={onClose}>
      <div className="space-y-4">
        <Field id="house-link" label="Link to the house" readOnly value={link} onFocus={(e) => e.target.select()} />
        <p>Whoever has the link can see the shape and rooms of the house. Your name and your costs aren't in it. We don't keep a copy: if you change the house, send a new link.</p>
      </div>
      <SendButtons subject="The house for our stand" text={text} />
    </Modal>
  );
};

export default ShareHouse;
