// Page setup: fills the page with text from i18n.js.
// Later steps will add wiring for buttons and forms here.

import { t, getLanguage } from "./i18n.js";

// Every element with data-i18n="someKey" gets the text for "someKey".
function applyTranslations() {
  document.documentElement.lang = getLanguage();
  document.documentElement.dir = t("dir");
  document.title = t("appTitle");

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
}

applyTranslations();
