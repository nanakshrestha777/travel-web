import Link from "next/link";

// Shown when the API cannot be reached, so the visitor still has a way forward.
export function ApiProblem({ what }: { what: string }) {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>{what} can’t be shown right now</h1>
        <p className="section-note">Please try again in a few minutes, or contact us and we will help you plan.</p>
        <p className="page-actions">
          <Link className="button" href="/#contact">
            Contact us
          </Link>
          <Link className="text-link" href="/">
            Back to the home page
          </Link>
        </p>
      </div>
    </section>
  );
}
