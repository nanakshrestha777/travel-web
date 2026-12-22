import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { getStaff } from "@/lib/staff";

export default async function StaffLoginPage() {
  if (await getStaff()) {
    redirect("/admin"); // already signed in
  }

  return (
    <section className="section">
      <div className="container admin-login">
        <p className="eyebrow">Staff only</p>
        <h1>Sign in</h1>
        <LoginForm />
      </div>
    </section>
  );
}
