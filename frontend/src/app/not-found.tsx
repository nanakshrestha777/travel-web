import Link from "next/link";

export default function NotFound() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>We can’t find that page</h1>
        <p className="section-note">The tour or place may have been removed, or the address may be mistyped.</p>
        <p className="page-actions">
          <Link className="button" href="/#tours">
            See all tours
          </Link>
          <Link className="text-link" href="/#destinations">
            Browse destinations
          </Link>
        </p>
      </div>
    </section>
  );
}
