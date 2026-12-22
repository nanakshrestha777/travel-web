import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/ApiProblem";
import { PageBanner } from "@/components/PageBanner";
import { QuoteAnswer } from "@/components/QuoteAnswer";
import { formatPrice } from "@/lib/format";
import { getProposal, type Proposal } from "@/lib/proposal";

// A quote is private to one traveller: keep it out of search engines,
// and don't tell other sites the address (it holds the secret link).
export const metadata: Metadata = {
  title: "Your trip quote | ABS Tour",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ProposalPage({ params }: PageProps<"/proposals/[token]">) {
  const { token } = await params;
  const proposal = await getProposal(token);

  if (proposal === "missing") {
    notFound();
  }
  if (proposal === null) {
    return <ApiProblem what="Your quote" />;
  }

  return (
    <>
      <PageBanner kicker={`Quote ${proposal.proposal_code}`} title={proposal.title}>
        <p className="page-banner-facts">
          For request {proposal.enquiry_reference}
          {proposal.version > 1 && ` · Version ${proposal.version}`}
        </p>
      </PageBanner>

      <section className="section">
        <div className="container detail-layout">
          <div className="detail-main">
            <StatusNote proposal={proposal} />
            <DayByDay proposal={proposal} />
            <Included proposal={proposal} />
            {proposal.status === "QUOTE_SENT" && !proposal.is_expired && <QuoteAnswer token={token} />}
          </div>
          <PriceSummary proposal={proposal} />
        </div>
      </section>
    </>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kathmandu",
});

const dateAndTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kathmandu",
});

// Tells the traveller where the quote stands and what happens next.
function StatusNote({ proposal }: { proposal: Proposal }) {
  if (proposal.status === "QUOTE_SENT" && proposal.is_expired) {
    return (
      <p className="quote-note">
        This quote has expired, because hotel and transport prices can change. Contact us and we will send you an
        updated one.
      </p>
    );
  }
  if (proposal.status === "QUOTE_SENT") {
    return (
      <p className="quote-note">
        Please check the plan and the price below.
        {proposal.expiry_at && ` This quote is open until ${dateAndTimeFormat.format(new Date(proposal.expiry_at))} (Nepal time).`}
      </p>
    );
  }
  if (proposal.status === "CUSTOMER_APPROVED") {
    return (
      <p className="quote-note quote-note-good">
        You approved this quote. We are now confirming your hotels and transport, and we will send you the payment
        details.
      </p>
    );
  }
  if (proposal.status === "CHANGES_REQUESTED") {
    return <p className="quote-note">You asked for changes. We will send you an updated quote soon.</p>;
  }
  return <p className="quote-note">This quote is no longer open. Contact us if you would like a new one.</p>;
}

function DayByDay({ proposal }: { proposal: Proposal }) {
  if (proposal.days.length === 0) {
    return null;
  }
  return (
    <div className="detail-block">
      <h2>Day by day</h2>
      <ol className="itinerary">
        {proposal.days.map((day) => (
          <li key={day.id}>
            <h3>
              Day {day.day_number}: {day.title}
            </h3>
            {day.trip_date && <p className="itinerary-facts">{dateFormat.format(new Date(day.trip_date))}</p>}
            {day.description && <p>{day.description}</p>}
            <p className="itinerary-facts">
              {day.meals_included.length > 0 && `Meals: ${day.meals_included.join(", ")}`}
              {day.meals_included.length > 0 && day.overnight_location && " · "}
              {day.overnight_location && `Night in ${day.overnight_location}`}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Included({ proposal }: { proposal: Proposal }) {
  if (proposal.inclusions.length === 0 && proposal.exclusions.length === 0) {
    return null;
  }
  return (
    <div className="detail-block included-columns">
      <div>
        <h2>Included</h2>
        <ul className="tick-list">
          {proposal.inclusions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div>
        <h2>Not included</h2>
        <ul className="cross-list">
          {proposal.exclusions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PriceSummary({ proposal }: { proposal: Proposal }) {
  const price = (paisa: number) => formatPrice(paisa, proposal.currency);

  return (
    <aside className="price-box" aria-label="Price">
      <h2 className="price-box-title">Price</h2>
      <ul className="quote-lines">
        {proposal.lines.map((line) => (
          <li key={line.id}>
            <span>
              {line.title}
              {line.quantity > 1 && ` × ${line.quantity}${line.unit_label ? ` ${line.unit_label}` : ""}`}
            </span>
            <span>{price(line.sell_price_paisa)}</span>
          </li>
        ))}
      </ul>
      <dl className="fact-list quote-totals">
        <div className="fact-row">
          <dt>Subtotal</dt>
          <dd>{price(proposal.subtotal_sell_paisa)}</dd>
        </div>
        {proposal.discount_paisa > 0 && (
          <div className="fact-row">
            <dt>Discount</dt>
            <dd>− {price(proposal.discount_paisa)}</dd>
          </div>
        )}
        {proposal.tax_total_paisa > 0 && (
          <div className="fact-row">
            <dt>Tax</dt>
            <dd>{price(proposal.tax_total_paisa)}</dd>
          </div>
        )}
      </dl>
      <p>Total</p>
      <p className="price-box-amount">{price(proposal.total_sell_paisa)}</p>
      <p className="price-box-note">You pay only after we confirm your trip.</p>
    </aside>
  );
}
