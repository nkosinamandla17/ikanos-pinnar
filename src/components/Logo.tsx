import { FULL_LOGO, SYMBOL } from "@/components/logo-paths";

/** The symbol on its black tile. Shown beside the name, so it stays silent for screen readers. */
export const LogoTile = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 800 800" aria-hidden className={className}>
    <rect width="800" height="800" rx="120" />
    <path transform="translate(40 208)" fill="#fff" fillRule="evenodd" d={SYMBOL} />
  </svg>
);

/** The whole logo with the name, in the colour of the text around it */
export const FullLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 815 520" role="img" aria-label="Ikanós Pinnâh" className={className}>
    <path fill="currentColor" fillRule="evenodd" d={FULL_LOGO} />
  </svg>
);
