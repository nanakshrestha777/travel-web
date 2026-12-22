import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";

// Staff sign-in for the admin panel. The API gives a login token; we keep it in a cookie
// that page scripts cannot read (httpOnly), that is sent only to /admin pages, and only
// from our own site (sameSite strict). Every check asks the API again, so a staff member
// who is switched off loses access at once.

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

export const sessionCookie = "staff_session";
export const sessionHours = 8; // the same as the API's JWT_EXPIRES_IN

const staffRoles = ["administrator", "manager", "travel_consultant", "reservation_officer", "finance"] as const;
export type StaffRole = (typeof staffRoles)[number];

export type StaffUser = {
  id: string;
  full_name: string;
  email: string;
  role: StaffRole;
};

export function isStaffRole(role: unknown): role is StaffRole {
  return staffRoles.includes(role as StaffRole);
}

export const roleNames: Record<StaffRole, string> = {
  administrator: "Administrator",
  manager: "Manager",
  travel_consultant: "Travel consultant",
  reservation_officer: "Reservation officer",
  finance: "Finance",
};

export async function saveSession(token: string) {
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production", // HTTPS only on the live site
    sameSite: "strict",
    path: "/admin",
    maxAge: sessionHours * 60 * 60,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: sessionCookie, path: "/admin" });
}

// Calls the API as the signed-in staff member. Never cached: every answer belongs to one person.
export async function staffFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = (await cookies()).get(sessionCookie)?.value ?? "";
  return fetch(`${apiUrl}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

// The signed-in staff member, or null when nobody (or a non-staff account) is signed in.
// cache() asks the API only once per page view, however many parts of the page call it.
export const getStaff = cache(async (): Promise<StaffUser | null> => {
  if (!(await cookies()).has(sessionCookie)) {
    return null;
  }
  try {
    const response = await staffFetch("/auth/me");
    if (!response.ok) {
      return null;
    }
    const { user } = (await response.json()) as { user: StaffUser };
    return isStaffRole(user.role) ? user : null;
  } catch (error) {
    console.error("Could not check the staff sign-in with the API:", error);
    return null;
  }
});

// For every admin page: send anyone who is not signed in to the login page.
export async function requireStaff(): Promise<StaffUser> {
  const staff = await getStaff();
  if (!staff) {
    redirect("/admin/login");
  }
  return staff;
}
