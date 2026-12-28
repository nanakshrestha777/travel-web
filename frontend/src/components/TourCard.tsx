import Image from "next/image";
import Link from "next/link";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import type { Tour } from "@/lib/api";
import { capitalize, formatDays, formatGroupSize, formatPrice } from "@/lib/format";
import { Rating } from "./Rating";

// A photo with a few short lines under it, the way Airbnb and GetYourGuide show a trip.
export function TourCard({ tour }: { tour: Tour }) {
  return (
    <article className="tour-card" data-reveal>
      <div className="tour-card-photo">
        <Image
          src={getDestinationPhoto(tour.destination_slug).src}
          alt=""
          width={960}
          height={640}
          sizes="(max-width: 760px) 100vw, 300px"
        />
        {tour.is_featured && <p className="tour-badge">Our pick</p>}
      </div>
      <div className="tour-details">
        <div className="tour-place">
          <p className="tour-label">{tour.destination_name}</p>
          <Rating average={tour.avg_rating} count={tour.review_count} />
        </div>
        <h3>
          {/* This link also covers the whole card, so the card can be clicked anywhere. */}
          <Link className="tour-card-link" href={`/tours/${tour.slug}`}>
            {tour.title}
          </Link>
        </h3>
        <p className="tour-facts">
          {formatDays(tour.duration_days)} · {capitalize(tour.difficulty)} · {formatGroupSize(tour)}
        </p>
        <p className="tour-price">
          From <strong>{formatPrice(tour.base_price_paisa, tour.currency)}</strong> per person
        </p>
      </div>
    </article>
  );
}
