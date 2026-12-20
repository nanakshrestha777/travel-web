import { photoCredits } from "@/data/photoCredits";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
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
