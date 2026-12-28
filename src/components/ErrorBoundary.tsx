import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Shows a way forward when a page fails, instead of a blank screen.
 * It also covers pages that can't be fetched: a dropped connection, or a new version published while the site was open.
 */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="wrap py-14" role="alert">
        <h1 className="font-display text-5xl leading-none">This page didn't load</h1>
        <p className="mb-6 mt-4 max-w-[56ch] text-lg">Check your connection, then load it again. If you had just sent something, look whether it was saved before you send it a second time.</p>
        <Button size="lg" onClick={() => location.reload()}>Load the page again</Button>
      </div>
    );
  }
}

export default ErrorBoundary;
