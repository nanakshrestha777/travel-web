import Link from "next/link";
import type { Tour } from "@/lib/api";
import type { TourSearch } from "@/lib/tourSearch";
import { TourCard } from "./TourCard";

type ToursProps = {
  tours: Tour[] | null; // null means the API could not be reached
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

export function Tours({ tours, search }: ToursProps) {
  const isSearching = search.destination !== "all" || search.maxDays !== "all";

  return (
    <section className="section section-tinted" id="tours">
      <div className="container">
        <div className="section-heading" data-reveal>
          <div>
            <p className="eyebrow">Ready-made trips</p>
            <h2>Popular tours</h2>
          </div>
          {isSearching && (
            <Link className="text-link" href="/#tours">
              Show all tours
            </Link>
          )}
        </div>
        <p className="section-note" role="status">
          {getResultText(tours, isSearching)}
        </p>
        <div className="tour-grid">
          {tours?.map((tour) => (
            <TourCard key={tour.id} tour={tour} />
          ))}
        </div>
      </div>
    </section>
  );
}
