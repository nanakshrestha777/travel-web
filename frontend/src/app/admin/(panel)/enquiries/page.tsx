import Link from "next/link";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { isEnquiryStatus, listEnquiries, statusNames, type Enquiry } from "@/lib/enquiries";
import { formatDate } from "@/lib/format";

// The inbox: every trip request, newest first, with a search and a status filter.
export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const status = isEnquiryStatus(params.status) ? params.status : "";
  const page = Math.max(1, Math.min(1000, Number(params.page) || 1));

  const list = await listEnquiries(search, status, page);
  const isFiltered = search !== "" || status !== "";

  // Builds the address of another page of the same search.
  function pageLink(number: number): string {
    const query = new URLSearchParams();
    if (search) query.set("q", search);
    if (status) query.set("status", status);
    if (number > 1) query.set("page", String(number));
    const text = query.toString();
    return text ? `/admin/enquiries?${text}` : "/admin/enquiries";
  }

  return (
    <section className="section admin-page">
      <div className="container">
        <h1>Trip requests</h1>
        <p className="section-note">What visitors sent from the &quot;Plan my trip&quot; form. The newest is on top.</p>

        <form className="admin-filter" action="/admin/enquiries" method="get">
          <div className="form-field">
            <label className="field-label" htmlFor="q">
              Search
            </label>
            <input id="q" name="q" type="search" defaultValue={search} maxLength={100} placeholder="Name, phone, email or reference" />
          </div>
          <div className="form-field">
            <label className="field-label" htmlFor="status">
              Status
            </label>
            <select id="status" name="status" defaultValue={status}>
              <option value="">All</option>
              {Object.entries(statusNames).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <button className="button button-small" type="submit">
            Show
          </button>
          {isFiltered && (
            <Link className="text-link" href="/admin/enquiries">
              Clear
            </Link>
          )}
        </form>

        {list === null && (
          <p className="form-message" role="alert">
            The trip requests can&apos;t be loaded right now. Please try again in a moment.
          </p>
        )}

        {list && list.data.length === 0 && (
          <p className="admin-empty">{isFiltered ? "No trip request matches this search." : "No trip requests yet."}</p>
        )}

        {list && list.data.length > 0 && (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Reference</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Trip</th>
                    <th scope="col">Dates</th>
                    <th scope="col">People</th>
                    <th scope="col">Status</th>
                    <th scope="col">Looked after by</th>
                    <th scope="col">Received</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((enquiry) => (
                    <EnquiryRow key={enquiry.id} enquiry={enquiry} />
                  ))}
                </tbody>
              </table>
            </div>

            <nav className="admin-pages" aria-label="Pages">
              <p>
                {list.total} {list.total === 1 ? "request" : "requests"} · page {list.page} of{" "}
                {Math.max(1, Math.ceil(list.total / list.limit))}
              </p>
              {list.page > 1 && (
                <Link className="text-link" href={pageLink(list.page - 1)}>
                  ← Newer
                </Link>
              )}
              {list.page * list.limit < list.total && (
                <Link className="text-link" href={pageLink(list.page + 1)}>
                  Older →
                </Link>
              )}
            </nav>
          </>
        )}
      </div>
    </section>
  );
}

function EnquiryRow({ enquiry }: { enquiry: Enquiry }) {
  return (
    <tr>
      <td>
        <Link className="admin-table-link" href={`/admin/enquiries/${enquiry.id}`}>
          {enquiry.reference_code}
        </Link>
      </td>
      <td>{enquiry.customer_name}</td>
      <td>{enquiry.destinations.join(", ")}</td>
      <td>
        {formatDate(enquiry.start_date)} – {formatDate(enquiry.end_date)}
      </td>
      <td>{enquiry.adult_count + enquiry.child_count}</td>
      <td>
        <StatusBadge status={enquiry.status} />
      </td>
      <td>{enquiry.assigned_to_name ?? <span className="optional">Nobody yet</span>}</td>
      <td>{formatDate(enquiry.created_at)}</td>
    </tr>
  );
}
