import Link from "next/link";
import { contact } from "@/data/contact";

export function Contact() {
  return (
    <section className="section" id="contact">
      <div className="container">
        <div className="contact-card" data-reveal>
          <div>
            <p className="eyebrow eyebrow-light">Talk to a real person</p>
            <h2>Not sure where to start?</h2>
            <p>
              Tell us your dates and what you enjoy. We will suggest a trip and a price, free and with no booking yet.
              Sample contact details are shown for now.
            </p>
          </div>
          <div className="contact-links">
            <Link className="button button-gold" href="/plan-trip">
              Plan my trip
            </Link>
            <a className="button button-outline" href={`tel:${contact.phoneForDialing}`}>
              Call {contact.phoneForDisplay}
            </a>
            <a className="button button-outline" href={`mailto:${contact.email}`}>
              {contact.email}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
