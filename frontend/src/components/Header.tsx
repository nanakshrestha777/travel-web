import Link from "next/link";

export function Header() {
  return (
    <header className="site-header">
      <div className="container header-content">
        <Link className="logo" href="/">
          ABS Tour
        </Link>
        <nav className="main-menu" aria-label="Main menu">
          <Link href="/#destinations">Destinations</Link>
          <Link href="/#tours">Tours</Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/plan-trip">Plan a trip</Link>
          <Link href="/#contact">Contact</Link>
        </nav>
      </div>
    </header>
  );
}
