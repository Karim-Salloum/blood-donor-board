// The success line: a circle that closes, a tick that draws itself, and the text.
// The drawing is done by style.css. Without animation the finished checkmark is
// simply there. The text carries the meaning, so the drawing is not read out.

const SVG = "http://www.w3.org/2000/svg";
const SHAPES = {
  "tick-circle": "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18",
  "tick-mark": "M7.5 12.5l3 3l6-6.5",
};

export function createTick() {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "icon tick");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const [name, shape] of Object.entries(SHAPES)) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("class", name);
    path.setAttribute("d", shape);
    path.setAttribute("pathLength", "100"); // so style.css can count the line as 0 to 100
    svg.append(path);
  }
  return svg;
}

// A new line every time, so the animation also plays when the same message comes twice.
export function showSuccess(element, text) {
  const line = document.createElement("span");
  line.className = "success-line";
  line.append(createTick(), text);
  element.replaceChildren(line);
}
