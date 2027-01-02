// Draws the notices of the person being viewed, as in-page banners (never a browser
// popup): for a donor about a cancelled request (step 11b), for a recipient about a
// donor who withdrew (step 11c). Each has its own "Dismiss notice" button.
// Everything is set with textContent, so a name is always shown as plain text.

import { t } from "./i18n.js";
import { formatBloodType } from "./matching.js";
import { createIcon } from "./icons.js";
import { unfold } from "./fold.js";

const shown = new WeakMap(); // container -> the ids of the notices in it

function noticeText(notice) {
  if (notice.kind === "cancelled") {
    return t("noticeCancelled", {
      name: String(notice.requesterName),
      bloodType: formatBloodType(String(notice.bloodType)),
      hospital: String(notice.hospital),
      city: String(notice.city),
    });
  }
  if (notice.kind === "withdrawn") {
    return t("noticeWithdrawn", {
      bloodType: formatBloodType(String(notice.bloodType)),
      hospital: String(notice.hospital),
      city: String(notice.city),
      reason: t(`withdrawReason_${notice.reason}`),
    });
  }
  return t("noticeGeneric");
}

// Fills `container` with one banner per notice, and hides it when there are none.
// A notice that was not there before unfolds.
// `onDismiss(noticeId)` is called when "Got it" is pressed.
export function renderNotices(container, notices, onDismiss) {
  const before = shown.get(container) ?? [];
  const banners = notices.map((notice) => {
    const banner = document.createElement("div");
    banner.className = "notice";
    const text = document.createElement("p");
    text.className = "notice-text";
    text.textContent = noticeText(notice);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button";
    button.textContent = t("noticeGotIt");
    button.addEventListener("click", () => onDismiss?.(notice.id));
    banner.append(createIcon("info"), text, button);
    return banner;
  });
  container.replaceChildren(...banners);
  container.hidden = notices.length === 0;
  shown.set(container, notices.map(({ id }) => id));
  notices.forEach(({ id }, index) => {
    if (!before.includes(id)) {
      unfold(banners[index], { time: "--time-fold" });
    }
  });
}
