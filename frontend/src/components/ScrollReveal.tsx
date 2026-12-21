"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Lets parts of the page rise gently into place the first time they scroll into view.
// Mark an element with data-reveal to use it. Without JavaScript, or for visitors who
// ask for less motion, everything is simply shown as normal.
export function ScrollReveal() {
  const pathname = usePathname(); // run again after moving to another page

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    // Only hide what is still below the screen, so nothing visible blinks out and back.
    const waiting = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (element) => !element.dataset.revealed && element.getBoundingClientRect().top > window.innerHeight,
    );
    if (waiting.length === 0) {
      return;
    }

    const watcher = new IntersectionObserver(
      (entries) => {
        const arriving = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target as HTMLElement);
        arriving.forEach((element, order) => {
          watcher.unobserve(element);
          show(element, order * 90); // items arriving together appear one after another
        });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );

    for (const element of waiting) {
      element.classList.add("reveal-pending");
      watcher.observe(element);
    }

    return () => {
      watcher.disconnect();
      // Never leave anything hidden if the page changes halfway.
      for (const element of waiting) {
        element.classList.remove("reveal-pending");
      }
    };
  }, [pathname]);

  return null;
}

function show(element: HTMLElement, delay: number) {
  element.dataset.revealed = "true";
  element.classList.remove("reveal-pending");
  if (element.dataset.reveal === "trail") {
    return; // the CSS draws this one itself once it is no longer pending
  }
  element.animate(
    [
      { opacity: 0, transform: "translateY(28px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 700, delay, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" },
  );
}
