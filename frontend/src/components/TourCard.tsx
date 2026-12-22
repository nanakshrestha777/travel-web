import Image from "next/image";
import Link from "next/link";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import type { Tour } from "@/lib/api";
import { capitalize, formatDays, formatGroupSize, formatPrice } from "@/lib/format";

export function TourCard({ tour }: { tour: Tour }) {
  return (
    <article className="tour-card" data-reveal>
      <div className="tour-card-photo">
        <Image
          src={getDestinationPhoto(tour.destination_slug).src}
          alt=""
          width={960}
          height={640}
          sizes="(max-width: 760px) 100vw, 400px"
        />
        <p className="chips">
          <span className="chip">{formatDays(tour.duration_days)}</span>
          <span className="chip">{capitalize(tour.difficulty)}</span>
        </p>
      </div>
      <div className="tour-details">
        <p className="tour-facts">{formatGroupSize(tour)}</p>
        <h3>{tour.title}</h3>
        {tour.summary && <p>{tour.summary}</p>}
        <div className="tour-footer">
          <p className="tour-price">
            From <strong>{formatPrice(tour.base_price_paisa, tour.currency)}</strong>
            <span>per person</span>
          </p>
          {/* This link also covers the whole card, so the card can be clicked anywhere. */}
          <Link className="tour-card-link" href={`/tours/${tour.slug}`}>
            See tour details <span className="link-arrow" aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
