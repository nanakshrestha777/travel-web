import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/ApiProblem";
import { PageBanner } from "@/components/PageBanner";
import { Rating } from "@/components/Rating";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import { promises } from "@/data/promises";
import { getTourDetail, type Review } from "@/lib/api";
import { capitalize, formatDays, formatGroupSize, formatPrice } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/tours/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const tour = await getTourDetail(slug); // the same request as the page, so the API is asked once

  if (tour === null || tour === "missing") {
    return { title: "Tour | ABS Tour" };
  }
  return {
    title: `${tour.title} | ABS Tour`,
    description: tour.summary ?? `A ${formatDays(tour.duration_days)} tour in ${tour.destination_name}.`,
  };
}

export default async function TourPage({ params }: PageProps<"/tours/[slug]">) {
  const { slug } = await params;
  const tour = await getTourDetail(slug);

  if (tour === "missing") {
    notFound();
  }
  if (tour === null) {
    return <ApiProblem what="This tour" />;
  }

  const photo = getDestinationPhoto(tour.destination_slug);

  return (
    <>
      <PageBanner
        kicker={<Link href={`/destinations/${tour.destination_slug}`}>{tour.destination_name}</Link>}
        title={tour.title}
      >
        <p className="page-banner-facts">
          {formatDays(tour.duration_days)} · {capitalize(tour.difficulty)} · {formatGroupSize(tour)}
        </p>
        <Rating average={tour.avg_rating} count={tour.review_count} />
      </PageBanner>

      <section className="section">
        <div className="container detail-layout">
          <div className="detail-main">
            <Image
              className="detail-photo"
              src={photo.src}
              alt={photo.description}
              width={960}
              height={640}
              sizes="(max-width: 900px) 100vw, 760px"
              priority
            />

            {tour.summary && <p className="detail-lead">{tour.summary}</p>}

            {tour.highlights.length > 0 && (
              <div data-reveal className="detail-block">
                <h2>Highlights</h2>
                <ul className="tick-list">
                  {tour.highlights.map((highlight) => (
                    <li key={highlight}>{highlight}</li>
                  ))}
                </ul>
              </div>
            )}

            {tour.itinerary.length > 0 && (
              <div data-reveal className="detail-block">
                <h2>Day by day</h2>
                <ol className="itinerary">
                  {tour.itinerary.map((day) => (
                    <li key={day.day_number}>
                      <h3>
                        Day {day.day_number}: {day.title}
                      </h3>
                      {day.description && <p>{day.description}</p>}
                      <p className="itinerary-facts">
                        {day.meals_included.length > 0 && `Meals: ${day.meals_included.join(", ")}`}
                        {day.meals_included.length > 0 && day.overnight_location && " · "}
                        {day.overnight_location && `Night in ${day.overnight_location}`}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {(tour.inclusions.length > 0 || tour.exclusions.length > 0) && (
              <div data-reveal className="detail-block included-columns">
                <div>
                  <h2>Included</h2>
                  <ul className="tick-list">
                    {tour.inclusions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h2>Not included</h2>
                  <ul className="cross-list">
                    {tour.exclusions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {tour.reviews.length > 0 && <Reviews reviews={tour.reviews} />}
          </div>

          <aside className="price-box" aria-label="Price and booking">
            <p>From</p>
            <p className="price-box-amount">{formatPrice(tour.base_price_paisa, tour.currency)}</p>
            <p className="price-box-note">per person</p>
            <dl className="fact-list">
              <dt>Length</dt>
              <dd>
                {formatDays(tour.duration_days)}
                {tour.duration_nights !== null && `, ${tour.duration_nights} nights`}
              </dd>
              <dt>Group</dt>
              <dd>{formatGroupSize(tour)}</dd>
              {tour.best_season && (
                <>
                  <dt>Best time</dt>
                  <dd>{tour.best_season}</dd>
                </>
              )}
            </dl>
            <Link className="button" href={`/plan-trip?tour=${tour.slug}`}>
              Ask about this tour
            </Link>
            {/* Answers "what am I signing up for?" right where the decision is made. */}
            <p className="price-box-free">Free to ask. Nothing is booked yet.</p>
            <ul className="tick-list reassure-list">
              {promises.map((promise) => (
                <li key={promise}>{promise}</li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      {/* Phones only: the price box above sits far down the page there. */}
      <div className="booking-bar">
        <p className="booking-bar-price">
          From <strong>{formatPrice(tour.base_price_paisa, tour.currency)}</strong>
          Free to ask
        </p>
        <Link className="button" href={`/plan-trip?tour=${tour.slug}`}>
          Ask about this tour
        </Link>
      </div>
    </>
  );
}

function Reviews({ reviews }: { reviews: Review[] }) {
  return (
    <div data-reveal className="detail-block">
      <h2>What travellers say</h2>
      <ul className="review-list">
        {reviews.map((review) => {
          const stars = Math.min(5, Math.max(0, Math.round(review.rating)));
          return (
          <li key={review.id}>
            <p className="review-rating" aria-label={`${review.rating} out of 5`}>
              {"★".repeat(stars)}
              {"☆".repeat(5 - stars)}
            </p>
            {review.title && <h3>{review.title}</h3>}
            {review.comment && <p>{review.comment}</p>}
            <p className="review-name">
              {review.reviewer_name}
              {review.is_verified_booking && " · Booked with us"}
            </p>
          </li>
          );
        })}
      </ul>
    </div>
  );
}
