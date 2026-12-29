// "Ghosts": when a card or notice is deleted, a plain copy of it folds
// away so the list closes the gap instead of jumping.
//
// The real card is already gone from the saved data and from the page by then.
// A ghost can't be clicked, focused or read out, and it is built from a short
// list of public lines only: never a name, a contact, or any attribute.

import { canAnimate } from "./motion.js";

export const GHOST_MS = 250;
const PUBLIC_LINES = ".request-title, .badge, .request-line:not(.accepted-line, .contact-line)";
const LISTS = ["board-accepted", "board-positive", "board-negative"];

// --- Pure function ---

// A list has a gap between its rows. Each ghost must close one gap too, but when
// only ghosts are left there is one gap less than there are ghosts.
export function gapsToClose(ghosts, liveRows) {
  return liveRows > 0 ? ghosts : Math.max(0, ghosts - 1);
}

// --- Building a ghost ---

// Only the tag, the classes and (if asked) the text: no ids, labels or titles.
function bareCopy(element, { withText = false } = {}) {
  const copy = document.createElement(element.tagName);
  copy.className = element.className;
  if (withText) {
    copy.textContent = element.textContent;
  }
  return copy;
}

function cardCopy(card) {
  const copy = bareCopy(card);
  for (const line of card.children) {
    if (line.matches(PUBLIC_LINES)) {
      copy.append(bareCopy(line, { withText: true }));
    }
  }
  return copy;
}

function sectionCopy(section, cards) {
  const copy = bareCopy(section);
  const list = document.createElement("ul");
  list.className = "request-list";
  list.append(...cards);
  copy.append(bareCopy(section.querySelector("h2"), { withText: true }), list);
  return copy;
}

// Makes `copy` a ghost that starts `height` pixels tall. The two margins (CSS
// lengths) are the space below it at the start and at the end.
function haunt(copy, height, { marginFrom = "0px", marginTo = "0px" } = {}) {
  copy.classList.add("ghost");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.style.setProperty("--ghost-height", `${height}px`);
  copy.style.setProperty("--ghost-time", `${GHOST_MS}ms`);
  copy.style.setProperty("--ghost-margin-from", marginFrom);
  copy.style.setProperty("--ghost-margin-to", marginTo);
  setTimeout(() => copy.remove(), GHOST_MS);
  return copy;
}

const heightOf = (element) => element.getBoundingClientRect().height;
const marginBelow = (element) => getComputedStyle(element).marginBlockEnd;
const liveRows = (list, selector) => [...list.querySelectorAll(`${selector}:not(.ghost)`)];

// --- Request cards ---

// Call this BEFORE the board is redrawn: remembers where every card is.
// Returns null when nothing may move now.
export function noteCards() {
  if (!canAnimate()) {
    return null;
  }
  const section = document.getElementById("accepted-section");
  return {
    sectionHeight: heightOf(section),
    cards: LISTS.flatMap((listId) => liveRows(document.getElementById(listId), ".request-card").map((card, index) => (
      { id: card.dataset.requestId, listId, index, height: heightOf(card), copy: cardCopy(card) }))),
  };
}

// Call this AFTER the board is redrawn: folds away the cards of `removedIds`.
export function foldCards(noted, removedIds) {
  if (!noted) {
    return;
  }
  for (const listId of LISTS) {
    const before = noted.cards.filter((card) => card.listId === listId);
    const removed = before.filter((card) => removedIds.includes(card.id));
    if (removed.length === 0) {
      continue;
    }
    const list = document.getElementById(listId);
    const section = document.getElementById("accepted-section");
    if (listId === "board-accepted" && section.hidden) {
      // The whole section went with its last card, so the section folds away.
      if (removed.length === before.length) {
        section.before(haunt(sectionCopy(section, removed.map((card) => card.copy)), noted.sectionHeight));
      }
      continue;
    }
    const gaps = gapsToClose(removed.length, list.children.length);
    removed.forEach(({ index, height, copy }, number) => {
      const marginTo = number < gaps ? "calc(-1 * var(--space-3))" : "0px";
      list.insertBefore(haunt(copy, height, { marginTo }), list.children[index] ?? null);
    });
  }
}

// --- Cancel notices ---

// Call this BEFORE the notices are redrawn. A notice may hold a name, so its
// ghost is only the empty box.
export function noteNotice(container, index) {
  const notice = liveRows(container, ".notice")[index];
  if (!notice || !canAnimate()) {
    return null;
  }
  return { index, height: heightOf(notice), copy: bareCopy(notice), margin: marginBelow(notice), lastMargin: marginBelow(container) };
}

// Call this AFTER. The container is hidden once its last notice is gone, so that
// ghost goes just before it.
export function foldNotice(container, noted) {
  if (!noted) {
    return;
  }
  const { index, height, copy, margin, lastMargin } = noted;
  if (container.hidden) {
    container.before(haunt(copy, height, { marginFrom: lastMargin }));
  } else {
    container.insertBefore(haunt(copy, height, { marginFrom: margin }), container.children[index] ?? null);
  }
}
