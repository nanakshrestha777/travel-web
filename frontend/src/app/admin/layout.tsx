import type { Metadata } from "next";
import type { ReactNode } from "react";

// The staff area is private: keep every admin page out of search engines.
export const metadata: Metadata = {
  title: "Staff | ABS Tour",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="admin">{children}</div>;
}
