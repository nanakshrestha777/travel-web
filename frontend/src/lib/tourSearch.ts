import type { Destination } from "./api";

export const maxDaysOptions = [3, 4, 6];

export type TourSearch = {
  destination: string; // a destination slug such as "pokhara", or "all"
  maxDays: number | "all";
};

type AddressValue = string | string[] | undefined;

// Anyone can type anything in the page address,
// so only values we know are accepted. Everything else becomes "all".
export function readTourSearch(
  address: Record<string, AddressValue>,
  destinations: Destination[],
): TourSearch {
  const destination = destinations.find(({ slug }) => slug === address.destination);
  const maxDays = maxDaysOptions.find((days) => String(days) === address.maxDays);

  return {
    destination: destination?.slug ?? "all",
    maxDays: maxDays ?? "all",
  };
}
