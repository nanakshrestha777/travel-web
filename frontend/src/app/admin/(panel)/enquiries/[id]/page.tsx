import Link from "next/link";
import { notFound } from "next/navigation";
import { EnquiryControls } from "@/components/admin/EnquiryControls";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { closedStatuses, getEnquiry, listColleagues, nextSteps, type EnquiryDetail } from "@/lib/enquiries";
import { formatDate, formatDateTime, formatPrice } from "@/lib/format";

// One trip request: what the customer asked for, how to reach them, and what staff do next.
export default async function EnquiryPage({ params }: PageProps<"/admin/enquiries/[id]">) {
  const { id } = await params;
  const [enquiry, colleagues] = await Promise.all([getEnquiry(id), listColleagues()]);

  if (enquiry === "missing") {
    notFound();
  }

  if (enquiry === null) {
    return (
      <section className="section admin-page">
        <div className="container">
          <p className="form-message" role="alert">
            This trip request can&apos;t be loaded right now. Please try again in a moment.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="section admin-page">
      <div className="container">
        <Link className="text-link" href="/admin/enquiries">
          ← All trip requests
        </Link>
        <div className="admin-title">
          <h1>{enquiry.reference_code}</h1>
          <StatusBadge status={enquiry.status} />
        </div>
        <p className="section-note">
          Received {formatDateTime(enquiry.created_at)} (Nepal time) from {enquiry.customer_name}
        </p>

        <div className="detail-layout admin-detail">
          <div className="detail-main">
            <TripFacts enquiry={enquiry} />
            <Quotes enquiry={enquiry} />
          </div>

          <aside className="price-box">
            <h2 className="price-box-title">Customer</h2>
            <dl className="fact-list">
              <div className="fact-row">
                <dt>Name</dt>
                <dd>{enquiry.customer_name}</dd>
              </div>
              {enquiry.customer_phone && (
                <div className="fact-row">
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${enquiry.customer_phone.replace(/[^+0-9]/g, "")}`}>{enquiry.customer_phone}</a>
                  </dd>
                </div>
              )}
              {enquiry.customer_email && (
                <div className="fact-row">
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${enquiry.customer_email}`}>{enquiry.customer_email}</a>
                  </dd>
                </div>
              )}
            </dl>

            <EnquiryControls
              id={enquiry.id}
              assignedTo={enquiry.assigned_to}
              colleagues={colleagues}
              steps={nextSteps[enquiry.status] ?? []}
              isClosed={closedStatuses.includes(enquiry.status)}
            />
          </aside>
        </div>
      </div>
    </section>
  );
}

// Everything the customer told us about the trip. Empty answers are left out.
function TripFacts({ enquiry }: { enquiry: EnquiryDetail }) {
  const facts: [string, string][] = [
    ["Places", enquiry.destinations.join(", ")],
    ["Starting from", enquiry.origin],
    ["Dates", `${formatDate(enquiry.start_date)} to ${formatDate(enquiry.end_date)}`],
    ["Adults", String(enquiry.adult_count)],
    ["Children", String(enquiry.child_count)],
  ];
  if (enquiry.budget_max_paisa !== null) {
    facts.push(["Budget", `up to ${formatPrice(enquiry.budget_max_paisa, enquiry.currency)}`]);
  }
  if (enquiry.vehicle_pref) facts.push(["Vehicle", enquiry.vehicle_pref]);
  if (enquiry.accommodation_pref) facts.push(["Hotel wishes", enquiry.accommodation_pref]);
  if (enquiry.activities_pref.length > 0) facts.push(["Activities", enquiry.activities_pref.join(", ")]);
  if (enquiry.lost_reason) facts.push(["Why it was closed", enquiry.lost_reason]);

  return (
    <div className="admin-card">
      <h2>The trip</h2>
      <dl className="fact-list">
        {facts.map(([name, value]) => (
          <div className="fact-row" key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {enquiry.special_needs && (
        <>
          <h3>Notes from the customer</h3>
          <p className="admin-notes">{enquiry.special_needs}</p>
        </>
      )}
    </div>
  );
}

// Quotes already written for this request (writing new ones comes with the quote builder).
function Quotes({ enquiry }: { enquiry: EnquiryDetail }) {
  if (enquiry.proposals.length === 0) {
    return null;
  }
  return (
    <div className="admin-card">
      <h2>Quotes</h2>
      <ul className="quote-lines">
        {enquiry.proposals.map((quote) => (
          <li key={quote.id}>
            <span>
              {quote.proposal_code} · version {quote.version} · {quote.status.replaceAll("_", " ").toLowerCase()}
            </span>
            <span>{formatPrice(quote.total_sell_paisa, enquiry.currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
