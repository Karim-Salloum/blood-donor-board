// Draws the requests on the board, in the positive or the negative column.
//
// Everything on a card is set with textContent (never innerHTML), so request
// text is always shown as plain text, never run as HTML. Urgency is written
// out in words on every card: colour is only extra.

import { t } from "./i18n.js";
import { formatBloodType } from "./matching.js";
import { URGENCIES, columnFor, sortRequests, canCancel } from "./requests.js";
import { createConfirmBox } from "./confirm-box.js";
import { createIcon } from "./icons.js";

// The "Accept this request" button and its in-page question (the shared box in
// confirm-box.js). Only "Yes, accept request" calls onAccept.
function createAcceptControls(request, onAccept) {
  const area = document.createElement("div");
  area.className = "accept-area";
  const button = make("button", "primary-button", t("acceptButton"));
  button.type = "button";
  button.setAttribute("aria-label", t("acceptAria", {
    bloodType: formatBloodType(String(request.bloodType)), hospital: String(request.hospital),
  }));
  const box = createConfirmBox({
    trigger: button,
    message: t("acceptConfirmText"),
    confirmLabel: t("acceptConfirmYes"),
    keepLabel: t("acceptConfirmKeep"),
    calm: true,
    onConfirm: () => onAccept?.(request.id),
  });
  area.append(button, box.element);
  return area;
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// "2026-12-25T12:30:00.000Z" -> "25 December 2026 at 14:30" (the visitor's own time)
export function formatDeadline(deadline) {
  return new Date(deadline).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
}

// The "Cancel request" button and its in-page question (the shared box in
// confirm-box.js, not a browser popup). Only "Yes, cancel request" calls onCancel.
function createCancelControls(request, onCancel) {
  const area = document.createElement("div");
  area.className = "cancel-area";

  const cancelButton = make("button", "danger-outline-button", t("cancelRequestButton"));
  cancelButton.type = "button";
  cancelButton.prepend(createIcon("trash"));
  cancelButton.setAttribute("aria-label", t("cancelRequestAria", {
    bloodType: formatBloodType(String(request.bloodType)), hospital: String(request.hospital),
  }));

  const box = createConfirmBox({
    trigger: cancelButton,
    message: t("cancelConfirmText"),
    confirmLabel: t("cancelConfirmYes"),
    keepLabel: t("cancelConfirmKeep"),
    hold: true,
    onConfirm: () => onCancel?.(request.id),
  });

  area.append(cancelButton, box.element);
  return area;
}

const COPIED_MS = 2000; // how long the button says "Copied"

// The donor's contact: an icon, "Email" or "Phone", the value, and a Copy button.
// No mailto: or tel: link, because every contact is made up.
function createContactBox({ method, value }) {
  const kind = method === "email" ? "email" : "phone";
  const box = make("div", "request-line contact-line", "");
  const icon = make("span", "contact-icon", "");
  icon.append(createIcon(kind === "email" ? "mail" : "phone"));
  const text = make("div", "contact-text", "");
  text.append(
    make("p", "contact-label", t(kind === "email" ? "contactMethodEmail" : "contactMethodPhone")),
    make("p", "contact-value", String(value)),
  );
  box.append(icon, text);
  if (navigator.clipboard?.writeText) { // only on https and localhost
    box.append(...createCopyButton(kind, String(value)));
  }
  return box;
}

// The value stays in this function: it is not in an attribute of the button.
function createCopyButton(kind, value) {
  const button = make("button", "secondary-button contact-copy", "");
  button.type = "button";
  button.setAttribute("aria-label", t(`copyContactAria_${kind}`));
  const label = make("span", "", t("copyContact"));
  button.append(createIcon("copy"), label);
  const status = make("span", "visually-hidden", "");
  status.setAttribute("role", "status");
  let timer = 0;

  const say = (text) => {
    clearTimeout(timer);
    label.textContent = text;
    status.textContent = text;
    timer = setTimeout(() => {
      label.textContent = t("copyContact");
      status.textContent = "";
    }, COPIED_MS);
  };
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value);
      say(t("copiedContact"));
    } catch {
      say(t("copyContactFailed")); // the browser refused
    }
  });
  return [button, status];
}

// One request as a card. It has no contact details and no names. With
// `canCancel: true` (the recipient who posted it) it also has a cancel button.
// `view` says what the viewer may know about an acceptance (see acceptanceView in
// acceptance.js). Contact is drawn ONLY from view.contact, which exists only for
// the recipient who posted the request: nobody else's page ever holds it.
export function createRequestCard(request, { canCancel: cancellable = false, onCancel, matchCount, view, onAccept } = {}) {
  const urgency = URGENCIES.includes(request.urgency) ? request.urgency : "low";
  const card = document.createElement("li");
  card.className = "request-card";
  card.dataset.requestId = request.id; // so js/ghost.js knows which card is which
  card.append(
    make("h4", "request-title", t("requestCardTitle", { bloodType: formatBloodType(String(request.bloodType)) })),
    make("p", `badge badge-${urgency}`, t("urgencyBadge", { level: t(`urgency_${urgency}`) })),
    make("p", "request-line", t("requestHospital", { hospital: String(request.hospital) })),
    make("p", "request-line", t("requestCity", { city: String(request.city) })),
    make("p", "request-line", t("requestDeadline", { deadline: formatDeadline(request.deadline) })),
  );
  if (Number.isInteger(matchCount) && view?.state !== "owner") { // only the owner's card gets a count: never names or contact
    card.append(make("p", "request-line", t(matchCount === 1 ? "matchCountOne" : "matchCountMany", { count: matchCount })));
  }
  if (view?.state === "owner") {
    card.append(make("p", "request-line accepted-line", t("acceptedOwner", { name: String(view.contact.name) })));
    card.append(createContactBox(view.contact));
  } else if (view?.state === "mine") {
    card.append(make("p", "request-line accepted-line", t("acceptedByYou")));
  } else if (view?.state === "taken") {
    card.append(make("p", "request-line accepted-line", t("acceptedByOther")));
  } else if (view?.state === "open" && view.canAccept) {
    card.append(createAcceptControls(request, onAccept));
  }
  if (cancellable) {
    card.append(createCancelControls(request, onCancel));
  }
  return card;
}

// Fills both columns from the list of requests. `user` is the profile being
// viewed (or null): only the recipient who posted a request gets its cancel
// button and its match count. `countMatches(request)` returns that count and
// `viewOf(request)` what the viewer may know about its acceptance.
export function renderBoard(requests, { user = null, onCancel, countMatches, viewOf, onAccept } = {}) {
  const cardFor = (request) => {
    const own = canCancel(request, user);
    return createRequestCard(request, { canCancel: own, onCancel, matchCount: own ? countMatches?.(request) : undefined, view: viewOf?.(request), onAccept });
  };
  for (const column of ["positive", "negative"]) {
    const cards = sortRequests(requests.filter((request) => columnFor(request.bloodType) === column));
    document.getElementById(`board-${column}`).replaceChildren(...cards.map(cardFor));
    document.getElementById(`board-${column}-empty`).hidden = cards.length > 0;
  }
}

// Fills the "Accepted requests" list (above the open board) with requests that a
// donor has accepted. Same cards as the board, so the same rules apply: only the
// recipient who posted a request sees the donor's contact, and only they can cancel it.
export function renderAccepted(requests, { user = null, onCancel, viewOf } = {}) {
  const cards = sortRequests(requests).map((request) =>
    createRequestCard(request, { canCancel: canCancel(request, user), onCancel, view: viewOf?.(request) }),
  );
  document.getElementById("board-accepted").replaceChildren(...cards);
  document.getElementById("board-accepted-empty").hidden = cards.length > 0;
}

// Why an accept was refused, shown where the visitor pressed. `place` is
// { list, index, id }: where the card was before the board was drawn again. If the
// card is still there the message goes at its end, where the button was. If it is
// gone, the message takes its place in the list. Returns the message.
export function showRefusal({ list, index, id }, text) {
  const card = list.querySelector(`.request-card:not(.ghost)[data-request-id="${CSS.escape(id)}"]`);
  const message = make(card ? "p" : "li", "field-error refusal", text);
  message.setAttribute("aria-hidden", "true"); // #refused-status reads it out
  if (card) {
    card.append(message);
  } else {
    list.insertBefore(message, list.children[index] ?? null);
  }
  return message;
}
