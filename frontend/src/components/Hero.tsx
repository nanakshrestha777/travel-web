import { promises } from "@/data/promises";
import type { Destination } from "@/lib/api";
import type { TourSearch } from "@/lib/tourSearch";
import { TourSearchForm } from "./TourSearchForm";

type HeroProps = {
  destinations: Destination[];
  search: TourSearch;
};

export function Hero({ destinations, search }: HeroProps) {
  return (
    <>
      <section className="hero">
        <div className="container hero-content">
          <h1>
            Wake up to the <em>Himalayas</em>
          </h1>
          <p className="hero-lead">Lakes, jungle, tea hills and high desert. Tell us what you love and we plan the rest.</p>
          <TourSearchForm destinations={destinations} search={search} />
        </div>
      </section>
      {/* Short promises right under the photo take the worry out of asking. */}
      <div className="trust-strip">
        <ul className="container promise-list">
          {promises.map((promise) => (
            <li key={promise}>{promise}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
