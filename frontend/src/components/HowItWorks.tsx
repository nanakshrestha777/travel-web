export function HowItWorks() {
  return (
    <section className="section" id="how-it-works">
      <div className="container">
        <div className="section-intro" data-reveal>
          <p className="eyebrow">No surprises</p>
          <h2>How it works</h2>
        </div>
        {/* A dotted trail draws itself from step to step when the list scrolls into view. */}
        <ol className="step-list" data-reveal="trail">
          <li data-reveal>
            <h3>Choose a tour</h3>
            <p>Search by place and trip length, and compare prices before you talk to anyone.</p>
          </li>
          <li data-reveal>
            <h3>Tell us your dates</h3>
            <p>Call or email with your dates and the number of travellers.</p>
          </li>
          <li data-reveal>
            <h3>Confirm and travel</h3>
            <p>We check rooms and transport first. You pay after your trip is confirmed.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}
