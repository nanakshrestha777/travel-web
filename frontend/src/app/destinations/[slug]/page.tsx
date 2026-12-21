import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/ApiProblem";
import { PageBanner } from "@/components/PageBanner";
import { TourCard } from "@/components/TourCard";
import { getDestinationPhoto } from "@/data/destinationPhotos";
import { getDestinationDetail } from "@/lib/api";
import { capitalize } from "@/lib/format";

// Known travel facts get a friendly label and unit. Others are shown with their key turned into words.
const factLabels: Record<string, [label: string, unit: string]> = {
  altitude_m: ["Altitude", " m"],
  flight_from_ktm_min: ["Flight from Kathmandu", " min"],
  drive_from_ktm_hours: ["Drive from Kathmandu", " hours"],
};

function readFacts(practicalInfo: Record<string, unknown>): [string, string][] {
  return Object.entries(practicalInfo)
    .filter(([, value]) => typeof value === "string" || typeof value === "number")
    .map(([key, value]) => {
      const [label, unit] = factLabels[key] ?? [capitalize(key.replaceAll("_", " ")), ""];
      const text = typeof value === "number" ? value.toLocaleString("en-US") : String(value);
      return [label, text + unit];
    });
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const destination = await getDestinationDetail(slug);

  if (destination === null || destination === "missing") {
    return { title: "Destination | ABS Tour" };
  }
  return {
    title: `${destination.name} tours | ABS Tour`,
    description: destination.summary ?? `Guided tours to ${destination.name}, Nepal.`,
  };
}

export default async function DestinationPage({ params }: PageProps<"/destinations/[slug]">) {
  const { slug } = await params;
  const destination = await getDestinationDetail(slug);

  if (destination === "missing") {
    notFound();
  }
  if (destination === null) {
    return <ApiProblem what="This destination" />;
  }

  const photo = getDestinationPhoto(destination.slug);
  const facts = readFacts(destination.practical_info ?? {});

  return (
    <>
      <PageBanner kicker={destination.region ?? "Nepal"} title={destination.name}>
        {destination.best_season && <p className="page-banner-facts">Best time to visit: {destination.best_season}</p>}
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
            {destination.summary && <p className="detail-lead">{destination.summary}</p>}
            {destination.safety_info && (
              <div data-reveal className="detail-block safety-note">
                <h2>Before you go</h2>
                <p>{destination.safety_info}</p>
              </div>
            )}
          </div>

          {facts.length > 0 && (
            <aside className="price-box" aria-label="Travel facts">
              <h2 className="price-box-title">Good to know</h2>
              <dl className="fact-list">
                {facts.map(([label, text]) => (
                  <div className="fact-row" key={label}>
                    <dt>{label}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
              <Link className="button" href={`/plan-trip?destination=${destination.slug}`}>
                Plan a trip here
              </Link>
            </aside>
          )}
        </div>
      </section>

      <section className="section section-tinted">
        <div className="container">
          <h2 data-reveal>Tours in {destination.name}</h2>
          {destination.packages.length === 0 ? (
            <p className="section-note">
              No tours here yet. <Link href={`/plan-trip?destination=${destination.slug}`}>Tell us your plans</Link> and we can make one for you.
            </p>
          ) : (
            <div className="tour-grid">
              {destination.packages.map((tour) => (
                <TourCard key={tour.id} tour={tour} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
