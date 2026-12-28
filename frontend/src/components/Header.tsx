"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const menuLinks = [
  { href: "/#destinations", label: "Destinations" },
  { href: "/#tours", label: "Tours" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#contact", label: "Contact" },
];

export function Header() {
  // Only matters on phones, where the menu is folded behind a button.
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isMenuOpen]);

  return (
    <header className="site-header">
      <div className="container header-content">
        <Link className="logo" href="/" onClick={() => setIsMenuOpen(false)}>
          ABS <span>Tour</span>
        </Link>
        {/* Choosing any link closes the menu again. */}
        <nav
          className={isMenuOpen ? "main-menu is-open" : "main-menu"}
          id="main-menu"
          aria-label="Main menu"
          onClick={() => setIsMenuOpen(false)}
        >
          {menuLinks.map((link) => (
            <Link href={link.href} key={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link className="button button-small" href="/plan-trip" onClick={() => setIsMenuOpen(false)}>
            Plan my trip
          </Link>
          <button
            className="menu-toggle"
            type="button"
            aria-controls="main-menu"
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <span className="menu-toggle-bars" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
