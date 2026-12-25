import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <main className="grid min-h-screen place-items-center p-6">
    <div>
      <h1 className="font-display text-6xl leading-none">Nothing built here</h1>
      <p className="mb-6 mt-3 text-lg">This page doesn't exist, or it has moved.</p>
      <Button asChild size="lg" ><Link to="/">Go to the home page</Link></Button>
    </div>
  </main>
);

export default NotFound;
