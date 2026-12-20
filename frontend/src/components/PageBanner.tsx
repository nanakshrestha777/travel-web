import type { ReactNode } from "react";

type PageBannerProps = {
  kicker: ReactNode; // small line above the title, such as a link back to the destination
  title: string;
  children?: ReactNode; // short facts under the title
};

// The dark band at the top of the tour and destination pages.
export function PageBanner({ kicker, title, children }: PageBannerProps) {
  return (
    <section className="page-banner">
      <div className="container page-banner-content">
        <p className="page-banner-kicker">{kicker}</p>
        <h1>{title}</h1>
        {children}
      </div>
    </section>
  );
}
