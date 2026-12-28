import Link from "next/link";
import type { ReactNode } from "react";
import { logOut } from "@/app/admin/actions";
import { requireStaff, roleNames } from "@/lib/staff";

// Every page inside (panel) needs a signed-in staff member.
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const staff = await requireStaff();

  return (
    <>
      <div className="admin-bar">
        <div className="container admin-bar-content">
          <nav className="admin-menu" aria-label="Staff menu">
            <Link href="/admin/enquiries">Trip requests</Link>
          </nav>
          <p className="admin-who">
            <strong>{staff.full_name}</strong> · {roleNames[staff.role]}
          </p>
          <form action={logOut}>
            <button className="button button-small button-quiet" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </div>
      {children}
    </>
  );
}
