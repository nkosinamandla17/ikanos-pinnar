import full from "@/assets/logo-full-white.svg";

/** The symbol on its black tile, the same file as the browser tab's icon. Shown beside the name, so it stays silent for screen readers. */
export const LogoTile = ({ className }: { className?: string }) => <img src={`${import.meta.env.BASE_URL}icon.svg?v=2`} width={800} height={800} alt="" className={className} />;

/** The whole logo with the name, in white for dark backgrounds */
export const FullLogo = ({ className }: { className?: string }) => <img src={full} width={815} height={520} loading="lazy" alt="Ikanós Pinnâh" className={className} />;
