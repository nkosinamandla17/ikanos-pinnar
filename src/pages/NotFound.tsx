import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <div className="wrap py-14 lg:py-24">
    <h1 className="font-display text-6xl leading-none">Nothing built here</h1>
    <p className="mb-6 mt-3 text-lg">This page doesn't exist, or it has moved.</p>
    <Button asChild size="lg"><Link to="/">Go to the home page</Link></Button>
  </div>
);

export default NotFound;
