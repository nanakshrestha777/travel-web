import type { Metadata } from "next";
import { EnquiryForm } from "@/components/EnquiryForm";
import { PageBanner } from "@/components/PageBanner";
import { getDestinations, getTourDetail, isSlug } from "@/lib/api";
import { emptyEnquiry, todayInNepal } from "@/lib/enquiry";

export const metadata: Metadata = {
  title: "Plan your trip | ABS Tour",
  description: "Tell us where and when you want to travel in Nepal, and we will send you a plan and price.",
};

function readSlug(value: string | string[] | undefined): string | null {
  return typeof value === "string" && isSlug(value) ? value : null;
}

export default async function PlanTripPage({ searchParams }: PageProps<"/plan-trip">) {
  const query = await searchParams;
  const tourSlug = readSlug(query.tour);
  const destinationSlug = readSlug(query.destination);

  const [destinations, tour] = await Promise.all([
    getDestinations(),
    tourSlug ? getTourDetail(tourSlug) : null,
  ]);
  const foundTour = tour && tour !== "missing" ? tour : null;
  const list = destinations ?? [];

  // Tick the place the visitor came from, so they have less to fill in.
  const startSlug = foundTour?.destination_slug ?? destinationSlug;
  const startPlace = list.find((destination) => destination.slug === startSlug);

  return (
    <>
      <PageBanner kicker="Plan your trip" title={foundTour ? `Ask about ${foundTour.title}` : "Tell us about your trip"}>
        <p className="page-banner-facts">Free and no booking yet. We reply within one working day.</p>
      </PageBanner>

      <section className="section">
        <div className="container narrow">
          {list.length === 0 ? (
            <p className="section-note">
              The form can’t be shown right now. Please try again soon, or contact us below.
            </p>
          ) : (
            <EnquiryForm
              destinationNames={list.map((destination) => destination.name)}
              startValues={{ ...emptyEnquiry, destinations: startPlace ? [startPlace.name] : [] }}
              tourSlug={foundTour ? foundTour.slug : null}
              today={todayInNepal()}
            />
          )}
        </div>
      </section>
    </>
  );
}
