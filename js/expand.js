// Lets a form open from the size and place of its button, and close back into it.
//
// The page gets its final layout at once, so nothing below moves twice. Only an
// empty frame behind the content grows, from the button's outline to the whole
// box, and turns from the button's colour into the card's. The content fades in
// after that. Closing is the reverse: the form is gone at once, and an empty space
// where it was shrinks to nothing, so everything below slides up and is never covered.
// An empty frame (never with anything typed) is drawn around that space. The
// registration form keeps its button, so it rolls down below it and back up.
// The drawing is in style.css (.is-expanding, .is-rolling, .closing-space and
// .closing-frame).

import { canAnimate, duration } from "./motion.js";
import { canFold } from "./fold.js";
import { keepScroll } from "./scroll.js";

let stopCurrent = null;

// Pure: how far the button is from each side of the opened box. `boxBefore` is the
// box while it was closed: its top left corner stays where it is.
export function insetsFor(button, boxBefore, boxAfter) {
  const top = Math.max(0, button.top - boxBefore.top);
  const left = Math.max(0, button.left - boxBefore.left);
  return {
    top,
    left,
    right: Math.max(0, boxAfter.width - left - button.width),
    bottom: Math.max(0, boxAfter.height - top - button.height),
  };
}

export function stopExpanding() {
  stopCurrent?.();
}

// `open()` shows the content (and moves the focus). It always runs at once.
export function expandFrom(button, box, open) {
  stopExpanding();
  const buttonSize = button.getBoundingClientRect();
  const before = box.getBoundingClientRect();
  open();
  if (!canAnimate()) {
    return;
  }

  const insets = insetsFor(buttonSize, before, box.getBoundingClientRect());
  const values = {};
  for (const [side, distance] of Object.entries(insets)) {
    values[`--from-${side}`] = `${distance}px`;
  }
  Object.entries(values).forEach(([name, value]) => box.style.setProperty(name, value));
  box.classList.add("is-expanding");
  endWith(() => {
    box.classList.remove("is-expanding");
    Object.keys(values).forEach((name) => box.style.removeProperty(name));
  });
}

// Runs `tidy` when the time is over, or earlier with stopExpanding().
function endWith(tidy) {
  const timer = setTimeout(stopExpanding, duration("--time-expand"));
  stopCurrent = () => {
    clearTimeout(timer);
    stopCurrent = null;
    tidy();
  };
}

function makePicture(className) {
  const picture = document.createElement("div");
  picture.className = className;
  picture.inert = true;
  picture.setAttribute("aria-hidden", "true");
  return picture;
}

// Runs `close()`, and puts an empty space in the page that is as tall as what went
// away and shrinks to nothing. The section stays as tall as it was until the space
// is there, so the page never gets shorter (and never moves) in between. If the scroll
// rules bring the top of the section back on the screen, the space is that much
// shorter: what is below starts exactly where the visitor saw it.
// `place(space)` puts it in the page. Returns the space, or null.
function closeSlowly(section, may, close, place) {
  if (!may) {
    close();
    return null;
  }
  let space = null;
  const { top, height } = section.getBoundingClientRect();
  section.style.setProperty("min-height", `${height}px`);
  try {
    close();
  } finally { // also after an error, or the section would stay too tall
    const moved = Math.max(0, section.getBoundingClientRect().top - top);
    keepScroll(() => {
      section.style.removeProperty("min-height");
      const gone = height - moved - section.getBoundingClientRect().height;
      if (gone > 0) {
        space = makePicture("closing-space");
        space.style.setProperty("--closing-height", `${gone}px`);
        place(space);
      }
    });
  }
  return space;
}

// The reverse of expandFrom. `close()` hides the content and shows the button. The
// frame lies behind the button.
export function collapseInto(button, box, close) {
  stopExpanding();
  const frame = makePicture("closing-frame closing-frame-button");
  const space = closeSlowly(box.closest("section"), canFold(box), close, (element) => {
    const size = box.getBoundingClientRect(); // its final size
    for (const [side, distance] of Object.entries(insetsFor(button.getBoundingClientRect(), size, size))) {
      frame.style.setProperty(`--to-${side}`, `${distance}px`);
    }
    box.classList.add("is-collapsing");
    box.append(element, frame);
  });
  if (space) {
    endWith(() => {
      box.classList.remove("is-collapsing");
      space.remove();
      frame.remove();
    });
  }
}

// For content below a button that stays: call this AFTER it is shown.
export function rollDown(content) {
  stopExpanding();
  if (canFold(content)) {
    content.classList.add("is-rolling");
    endWith(() => content.classList.remove("is-rolling"));
  }
}

// The reverse of rollDown.
export function rollUp(button, content, close) {
  stopExpanding();
  const space = closeSlowly(content.closest("section"), canFold(content), close, (element) => {
    element.append(makePicture("closing-frame"));
    button.after(element);
  });
  if (space) {
    endWith(() => space.remove());
  }
}
