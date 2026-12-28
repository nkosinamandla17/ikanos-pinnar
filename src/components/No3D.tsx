import { Button } from "@/components/ui/button";

/** Says why the house is a flat drawing, and what to do about it */
const No3D = () => (
  <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">
    <p className="max-w-[70ch]">This is a flat drawing, because the 3D house didn't load. Check your connection, then load the page again.</p>
    <Button variant="outline" className="h-11" onClick={() => location.reload()}>Load the page again</Button>
  </div>
);

export default No3D;
