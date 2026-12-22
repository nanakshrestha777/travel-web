import type { Destination } from "@/lib/api";
import type { TourSearch } from "@/lib/tourSearch";
import { TourSearchForm } from "./TourSearchForm";

type HeroProps = {
  destinations: Destination[];
  search: TourSearch;
};

// Promises we already keep on every trip. Shown under the search to take the worry out of asking.
const promises = ["Pay only after your trip is confirmed", "Answer within one working day", "Planned by a team in Nepal"];

export function Hero({ destinations, search }: HeroProps) {
  return (
    <section className="hero">
      <div className="container hero-content">
        <p className="eyebrow eyebrow-light">Namaste · Trips across Nepal</p>
        <h1>
          Wake up to the <em>Himalayas</em>
        </h1>
        <p className="hero-lead">Lakes, jungle, tea hills and high desert. Tell us what you love and we plan the rest.</p>
        <TourSearchForm destinations={destinations} search={search} />
        <ul className="promise-list">
          {promises.map((promise) => (
            <li key={promise}>{promise}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
