import Link from "next/link";

export function Header() {
  return (
    <header className="site-header">
      <div className="prayer-flags" aria-hidden="true" />
      <div className="container header-content">
        <Link className="logo" href="/">
          ABS <span>Tour</span>
        </Link>
        <nav className="main-menu" aria-label="Main menu">
          <Link href="/#destinations">Destinations</Link>
          <Link href="/#tours">Tours</Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/#contact">Contact</Link>
          <Link className="button button-small" href="/plan-trip">
            Plan my trip
          </Link>
        </nav>
      </div>
    </header>
  );
}
