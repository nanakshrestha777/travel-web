import Link from "next/link";
import { contact } from "@/data/contact";
import { photoCredits } from "@/data/photoCredits";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="prayer-flags" aria-hidden="true" />
      <div className="container footer-columns">
        <div>
          <p className="logo logo-light">
            ABS <span>Tour</span>
          </p>
          <p>Short guided trips across Nepal, planned by people who live here.</p>
        </div>
        <nav aria-label="Footer menu">
          <p className="footer-title">Explore</p>
          <Link href="/#destinations">Destinations</Link>
          <Link href="/#tours">Tours</Link>
          <Link href="/plan-trip">Plan my trip</Link>
        </nav>
        <div>
          <p className="footer-title">Contact</p>
          <a href={`tel:${contact.phoneForDialing}`}>{contact.phoneForDisplay}</a>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
        </div>
      </div>
      <div className="container footer-bottom">
        <p>© {new Date().getFullYear()} ABS Tour, Nepal</p>
        <details>
          <summary>Photo credits</summary>
          <p>All photos are from Wikimedia Commons, resized, and cropped to fit the page.</p>
          <ul>
            {photoCredits.map((credit) => (
              <li key={credit.subject}>
                <a href={credit.photoUrl}>{credit.subject}</a> by {credit.photographer},{" "}
                <a href={credit.licenceUrl}>{credit.licenceName}</a>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </footer>
  );
}
