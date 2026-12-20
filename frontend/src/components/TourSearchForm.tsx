import type { Destination } from "@/lib/api";
import { maxDaysOptions, type TourSearch } from "@/lib/tourSearch";

type TourSearchFormProps = {
  destinations: Destination[];
  search: TourSearch;
};

// A normal HTML form. It opens an address like /?destination=pokhara&maxDays=3#tours
// and the home page then shows the matching tours.
export function TourSearchForm({ destinations, search }: TourSearchFormProps) {
  return (
    <form
      className="tour-search"
      action="/#tours"
      // A new key refreshes the two lists when the search changes.
      key={`${search.destination}-${search.maxDays}`}
    >
      <div className="form-field">
        <label htmlFor="destination-select">Destination</label>
        <select id="destination-select" name="destination" defaultValue={search.destination}>
          <option value="all">Anywhere in Nepal</option>
          {destinations.map((destination) => (
            <option key={destination.id} value={destination.slug}>
              {destination.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label htmlFor="max-days-select">Trip length</label>
        <select id="max-days-select" name="maxDays" defaultValue={search.maxDays}>
          <option value="all">Any length</option>
          {maxDaysOptions.map((days) => (
            <option key={days} value={days}>
              Up to {days} days
            </option>
          ))}
        </select>
      </div>
      <button className="button" type="submit">
        Find tours
      </button>
    </form>
  );
}
