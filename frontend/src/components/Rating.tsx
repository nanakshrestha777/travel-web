type RatingProps = {
  average: number | string; // the API sends numbers as text on some pages
  count: number | string;
};

// Shows the average score from real traveller reviews. Shows nothing until a tour has a review.
export function Rating({ average, count }: RatingProps) {
  const reviews = Number(count);
  const score = Number(average);

  if (!Number.isFinite(score) || !(reviews > 0)) {
    return null;
  }

  return (
    <p className="rating">
      <span aria-hidden="true">★</span> <span className="visually-hidden">Rated</span> <strong>{score.toFixed(1)}</strong>{" "}
      <span className="visually-hidden">out of 5</span>
      <span className="rating-count">
        ({reviews} {reviews === 1 ? "review" : "reviews"})
      </span>
    </p>
  );
}
