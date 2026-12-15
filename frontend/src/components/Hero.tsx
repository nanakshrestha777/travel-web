import type { Destination } from "@/lib/api";
import type { TourSearch } from "@/lib/tourSearch";
import { TourSearchForm } from "./TourSearchForm";

type HeroProps = {
  destinations: Destination[];
  search: TourSearch;
};

export function Hero({ destinations, search }: HeroProps) {
  return (
    <section className="hero">
      <div className="container hero-content">
        <h1>Where in Nepal do you want to go?</h1>
        <p>Find a guided trip to the lakes, jungle, tea hills or high desert.</p>
        <TourSearchForm destinations={destinations} search={search} />
      </div>
    </section>
  );
}
