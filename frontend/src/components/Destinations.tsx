import Image from "next/image";
import Link from "next/link";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import type { Destination } from "@/lib/api";

// Clicking a destination opens its own page with its tours.
export function Destinations({ destinations }: { destinations: Destination[] }) {
  return (
    <section className="section" id="destinations">
      <div className="container">
        <div className="section-intro" data-reveal>
          <p className="eyebrow">Where to go</p>
          <h2>Places to start</h2>
          <p className="section-note">Each place has its own season. Pick one and see the trips we run there.</p>
        </div>
        {destinations.length === 0 && (
          <p className="section-note">Destinations can’t be shown right now. Please try again soon.</p>
        )}
        <div className="destination-grid">
          {destinations.map((destination) => {
            const photo = getDestinationPhoto(destination.slug);

            return (
              <Link
                className="destination-card"
                data-reveal
                href={`/destinations/${destination.slug}`}
                key={destination.id}
              >
                <Image
                  src={photo.src}
                  alt={photo.description}
                  width={960}
                  height={640}
                  sizes="(max-width: 760px) 100vw, 600px"
                />
                <span className="destination-text">
                  <strong>{destination.name}</strong>
                  {destination.best_season && <span className="season">Best {destination.best_season}</span>}
                  <span className="destination-more" aria-hidden="true">
                    See tours <span className="link-arrow">→</span>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
