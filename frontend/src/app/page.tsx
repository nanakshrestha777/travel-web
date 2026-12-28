import { Contact } from "@/components/Contact";
import { Destinations } from "@/components/Destinations";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
import { Tours } from "@/components/Tours";
import { getDestinations, getTours } from "@/lib/api";
import { readTourSearch } from "@/lib/tourSearch";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const destinations = (await getDestinations()) ?? [];
  const search = readTourSearch(await searchParams, destinations);
  const tours = await getTours(search);

  return (
    <>
      <Hero destinations={destinations} search={search} />
      <Destinations destinations={destinations} />
      <Tours tours={tours} destinations={destinations} search={search} />
      <HowItWorks />
      <Contact />
    </>
  );
}
