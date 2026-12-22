import { requireStaff } from "@/lib/staff";

export default async function AdminHomePage() {
  const staff = await requireStaff();

  return (
    <section className="section">
      <div className="container">
        <p className="eyebrow">Staff area</p>
        <h1>Namaste, {staff.full_name.split(" ")[0]}</h1>
        <p className="section-note">Trip requests and quotes will appear here.</p>
      </div>
    </section>
  );
}
