// Draws the requests on the board, in the positive or the negative column.
//
// Everything on a card is set with textContent (never innerHTML), so request
// text is always shown as plain text, never run as HTML. Urgency is written
// out in words on every card: colour is only extra.

import { t } from "./i18n.js";
import { formatBloodType } from "./matching.js";
import { URGENCIES, columnFor, sortRequests, canCancel } from "./requests.js";
import { createConfirmBox } from "./confirm-box.js";

function make(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// "2026-12-25T12:30:00.000Z" -> "25 December 2026 at 14:30" (the visitor's own time)
function formatDeadline(deadline) {
  return new Date(deadline).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
}

// The "Cancel request" button and its in-page question (the shared box in
// confirm-box.js, not a browser popup). Only "Yes, cancel request" calls onCancel.
function createCancelControls(request, onCancel) {
  const area = document.createElement("div");
  area.className = "cancel-area";

  const cancelButton = make("button", "danger-outline-button", t("cancelRequestButton"));
  cancelButton.type = "button";
  cancelButton.setAttribute("aria-label", t("cancelRequestAria", {
    bloodType: formatBloodType(String(request.bloodType)), hospital: String(request.hospital),
  }));

  const box = createConfirmBox({
    trigger: cancelButton,
    message: t("cancelConfirmText"),
    confirmLabel: t("cancelConfirmYes"),
    keepLabel: t("cancelConfirmKeep"),
    onConfirm: () => onCancel?.(request.id),
  });

  area.append(cancelButton, box.element);
  return area;
}

// One request as a card. It has no contact details and no names. With
// `canCancel: true` (the recipient who posted it) it also has a cancel button.
export function createRequestCard(request, { canCancel: cancellable = false, onCancel, matchCount } = {}) {
  const urgency = URGENCIES.includes(request.urgency) ? request.urgency : "low";
  const card = document.createElement("li");
  card.className = "request-card";
  card.append(
    make("h4", "request-title", t("requestCardTitle", { bloodType: formatBloodType(String(request.bloodType)) })),
    make("p", `badge badge-${urgency}`, t("urgencyBadge", { level: t(`urgency_${urgency}`) })),
    make("p", "request-line", t("requestHospital", { hospital: String(request.hospital) })),
    make("p", "request-line", t("requestCity", { city: String(request.city) })),
    make("p", "request-line", t("requestDeadline", { deadline: formatDeadline(request.deadline) })),
  );
  if (Number.isInteger(matchCount)) { // only the owner's card gets a count: never names or contact
    card.append(make("p", "request-line", t(matchCount === 1 ? "matchCountOne" : "matchCountMany", { count: matchCount })));
  }
  if (cancellable) {
    card.append(createCancelControls(request, onCancel));
  }
  return card;
}

// Fills both columns from the list of requests. `user` is the profile being
// viewed (or null): only the recipient who posted a request gets its cancel
// button and its match count. `countMatches(request)` returns that count.
export function renderBoard(requests, { user = null, onCancel, countMatches } = {}) {
  for (const column of ["positive", "negative"]) {
    const cards = sortRequests(requests.filter((request) => columnFor(request.bloodType) === column));
    document.getElementById(`board-${column}`).replaceChildren(
      ...cards.map((request) => {
        const own = canCancel(request, user);
        return createRequestCard(request, { canCancel: own, onCancel, matchCount: own ? countMatches?.(request) : undefined });
      }),
    );
    document.getElementById(`board-${column}-empty`).hidden = cards.length > 0;
  }
}
