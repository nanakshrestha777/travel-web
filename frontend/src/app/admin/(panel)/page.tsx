import { redirect } from "next/navigation";

// Trip requests are the first thing staff need, so the staff area opens there.
export default function AdminHomePage() {
  redirect("/admin/enquiries");
}
