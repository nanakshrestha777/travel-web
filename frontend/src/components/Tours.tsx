import Link from "next/link";
import type { Destination, Tour } from "@/lib/api";
import type { TourSearch } from "@/lib/tourSearch";
import { TourCard } from "./TourCard";

type ToursProps = {
  tours: Tour[] | null; // null means the API could not be reached
  destinations: Destination[];
  search: TourSearch;
};

function getResultText(tours: Tour[] | null, isSearching: boolean): string {
  if (tours === null) {
    return "Tours can’t be shown right now. Please try again soon, or contact us below.";
  }
  if (!isSearching) {
    return tours.length === 0
      ? "New tours are coming soon."
      : "Choose a tour and ask us about your dates.";
  }
  if (tours.length === 0) {
    return "No tours match yet. Contact us below and we can plan a trip for you.";
  }
  return tours.length === 1
    ? "1 tour matches your search."
    : `${tours.length} tours match your search.`;
}

export function Tours({ tours, destinations, search }: ToursProps) {
  const isSearching = search.destination !== "all" || search.maxDays !== "all";

  // The address that shows one place's tours, keeping the trip length already chosen.
  function linkFor(destinationSlug: string): string {
    const query = new URLSearchParams();
    if (destinationSlug !== "all") {
      query.set("destination", destinationSlug);
    }
    if (search.maxDays !== "all") {
      query.set("maxDays", String(search.maxDays));
    }
    return query.size > 0 ? `/?${query}#tours` : "/#tours";
  }

  const chips = [{ slug: "all", name: "All places" }, ...destinations];

  return (
    <section className="section" id="tours">
      <div className="container">
        <div className="section-heading" data-reveal>
          <h2>Popular tours</h2>
          {isSearching && (
            <Link className="text-link" href="/#tours">
              Show all tours
            </Link>
          )}
        </div>
        <p className="section-note" role="status">
          {getResultText(tours, isSearching)}
        </p>
        <nav className="filter-chips" aria-label="Show tours by place">
          {chips.map((chip) => (
            <Link
              className={chip.slug === search.destination ? "filter-chip filter-chip-active" : "filter-chip"}
              aria-current={chip.slug === search.destination ? "true" : undefined}
              href={linkFor(chip.slug)}
              key={chip.slug}
            >
              {chip.name}
            </Link>
          ))}
        </nav>
        <div className="tour-grid">
          {tours?.map((tour) => (
            <TourCard key={tour.id} tour={tour} />
          ))}
        </div>
      </div>
    </section>
  );
}
