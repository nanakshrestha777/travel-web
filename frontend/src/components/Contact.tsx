import { contact } from "@/data/contact";

export function Contact() {
  return (
    <section className="section section-dark" id="contact">
      <div className="container contact-content">
        <div>
          <h2>Plan your trip with us</h2>
          <p>Tell us where, when and how many people. Sample contact details are shown for now.</p>
        </div>
        <div className="contact-links">
          <a className="button" href={`tel:${contact.phoneForDialing}`}>
            Call {contact.phoneForDisplay}
          </a>
          <a className="button button-outline" href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
        </div>
      </div>
    </section>
  );
}
