import Image from "next/image";
import Link from "next/link";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import type { Tour } from "@/lib/api";
import { capitalize, formatDays, formatGroupSize, formatPrice } from "@/lib/format";

export function TourCard({ tour }: { tour: Tour }) {
  return (
    <article className="tour-card" data-reveal>
      <Image
        src={getDestinationPhoto(tour.destination_slug).src}
        alt=""
        width={960}
        height={640}
        sizes="(max-width: 760px) 100vw, 400px"
      />
      <div className="tour-details">
        <p className="tour-facts">
          {formatDays(tour.duration_days)} · {capitalize(tour.difficulty)} · {formatGroupSize(tour)}
        </p>
        <h3>{tour.title}</h3>
        {tour.summary && <p>{tour.summary}</p>}
        <div className="tour-footer">
          <p className="tour-price">
            From <strong>{formatPrice(tour.base_price_paisa, tour.currency)}</strong>
          </p>
          <Link href={`/tours/${tour.slug}`}>See tour details</Link>
        </div>
      </div>
    </article>
  );
}
