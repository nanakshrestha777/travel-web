export function HowItWorks() {
  return (
    <section className="section section-tinted" id="how-it-works">
      <div className="container">
        <div className="section-intro" data-reveal>
          <h2>How it works</h2>
          <p className="section-note">Three steps, and no payment until your trip is confirmed.</p>
        </div>
        <ol className="step-list">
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
