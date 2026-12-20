"use strict";

// This file filters the tour cards by destination and trip length.

const searchForm = document.getElementById("tour-search-form");
const destinationSelect = document.getElementById("destination-select");
const maxDaysSelect = document.getElementById("max-days-select");
const searchResult = document.getElementById("search-result");
const showAllButton = document.getElementById("show-all-button");
const toursSection = document.getElementById("tours");
const tourCards = document.querySelectorAll(".tour-card");
const destinationCards = document.querySelectorAll(".destination-card");

const defaultResultText = searchResult.textContent;

function tourMatchesSearch(tourCard) {
  const chosenDestination = destinationSelect.value;
  const chosenMaxDays = maxDaysSelect.value;

  const destinationMatches =
    chosenDestination === "all" || tourCard.dataset.destination === chosenDestination;
  const daysMatch =
    chosenMaxDays === "all" || Number(tourCard.dataset.days) <= Number(chosenMaxDays);

  return destinationMatches && daysMatch;
}

function getResultText(visibleTourCount) {
  if (visibleTourCount === tourCards.length) {
    return defaultResultText;
  }
  if (visibleTourCount === 0) {
    return "No tours match. Try a longer trip or another destination.";
  }
  if (visibleTourCount === 1) {
    return "1 tour matches your search. Sample price, per person.";
  }
  return `${visibleTourCount} tours match your search. Sample prices, per person.`;
}

function updateTours() {
  let visibleTourCount = 0;

  for (const tourCard of tourCards) {
    const isMatch = tourMatchesSearch(tourCard);
    tourCard.hidden = !isMatch;

    if (isMatch) {
      visibleTourCount += 1;
    }
  }

  // textContent shows plain text only, so it can never run harmful code.
  searchResult.textContent = getResultText(visibleTourCount);
  showAllButton.hidden = visibleTourCount === tourCards.length;
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stay on this page
  updateTours();
  toursSection.scrollIntoView();
});

for (const destinationCard of destinationCards) {
  destinationCard.addEventListener("click", () => {
    destinationSelect.value = destinationCard.dataset.destination;
    maxDaysSelect.value = "all";
    updateTours();
  });
}

showAllButton.addEventListener("click", () => {
  searchForm.reset();
  updateTours();
});
