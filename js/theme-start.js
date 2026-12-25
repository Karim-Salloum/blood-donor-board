// Sets the light or dark theme before the page is drawn, so a visitor with a
// dark device never sees a white flash. It is a plain script (not a module)
// because modules only run after the page has loaded, and it is a file because
// our Content-Security-Policy blocks scripts written inside the page.
// The same rule is in js/theme.js (chooseTheme); a test checks that they agree.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem("bloodDonorBoard.theme");
  } catch (error) {
    // Storage is blocked: follow the device setting.
  }
  var dark = saved === "dark" || (saved !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
