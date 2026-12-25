// Shows problems under the fields of a form: a field is checked when the visitor
// leaves it, and checked again while they type once it shows a problem.
// Used by the registration form, the self-check and the request form.
//
// There are no rules here. `getErrors()` asks the form's own rules and returns
// { fieldName: message } for every problem there is right now.

import { t } from "./i18n.js";

// "Problem: Please choose a city." (the icon comes from .field-error in style.css).
// The word keeps an error different from a note without relying on colour.
export function writeProblem(line, message) {
  line.replaceChildren();
  if (message) {
    const label = document.createElement("strong");
    label.textContent = t("errorLabel");
    line.append(label, ` ${message}`);
  }
}

// `fields` is { name: { line, marks, focus } } in page order:
//   line:  the element for the message (inside the field's own .field block)
//   marks: the elements that get aria-invalid and are linked to the message
//   focus: the input to focus when this is the first problem
// `related` is { name: [other names] }: fields to check again after leaving `name`,
// if they were visited too (the time decides whether the date is in the past).
export function createFieldErrors({ root, fields, getErrors, related = {} }) {
  const visited = new Set();
  let pressed = null; // what the mouse or finger last pressed (null after a key)
  let isDown = false;
  let waiting = []; // checks to run once the press is over

  for (const { line, marks } of Object.values(fields)) {
    for (const mark of marks) {
      const ids = (mark.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);
      if (!ids.includes(line.id)) {
        mark.setAttribute("aria-describedby", [...ids, line.id].join(" "));
      }
    }
  }

  const isShown = (name) => fields[name].line.textContent !== "";

  function set(name, message) {
    const { line, marks } = fields[name];
    writeProblem(line, message);
    for (const mark of marks) {
      if (message) {
        mark.setAttribute("aria-invalid", "true");
      } else {
        mark.removeAttribute("aria-invalid");
      }
    }
  }

  function check(name) {
    set(name, getErrors()[name]);
  }

  // A check waits until the press or tap is over: a message that appears between
  // "down" and "up" moves the page, and the click would miss its button.
  function afterPress(run) {
    if (isDown) {
      waiting.push(run);
    } else {
      setTimeout(run, 0);
    }
  }
  function release() {
    isDown = false;
    const runs = waiting;
    waiting = [];
    setTimeout(() => runs.forEach((run) => run()), 0);
  }
  document.addEventListener("pointerdown", (event) => {
    pressed = event.target;
    isDown = true;
  }, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  document.addEventListener("keydown", () => {
    pressed = null;
  }, true);

  root.addEventListener("focusout", (event) => {
    const name = Object.keys(fields).find((key) => fields[key].line.closest(".field").contains(event.target));
    if (!name || fields[name].line.closest(".field").contains(event.relatedTarget)) {
      return; // still inside the same field (day to month, or one radio button to the next)
    }
    if (document.activeElement === event.target) {
      return; // only the window or tab changed: the visitor hasn't left the field
    }
    const goingTo = event.relatedTarget ?? pressed;
    if (goingTo?.closest?.("[data-skip-check]")) {
      return; // Back, Close and Leave never bring up new problems
    }
    visited.add(name);
    afterPress(() => {
      if (!visited.has(name) || fields[name].line.closest("[hidden]")) {
        return; // the form was cleared, or another step is showing by now
      }
      check(name);
      (related[name] ?? []).filter((other) => visited.has(other)).forEach(check);
    });
  });

  // Typing updates the messages already on screen. It never adds new ones.
  function refresh() {
    const errors = getErrors();
    Object.keys(fields).filter(isShown).forEach((name) => set(name, errors[name]));
  }
  root.addEventListener("input", refresh);
  root.addEventListener("change", refresh);

  return {
    check,
    refresh,
    hasProblems: () => Object.keys(fields).some(isShown),
    clear(names = Object.keys(fields)) {
      for (const name of names) {
        visited.delete(name);
        set(name, "");
      }
    },
    // Shows the problems of these fields and returns the first input to focus (or null).
    show(names = Object.keys(fields)) {
      const errors = getErrors();
      for (const name of names) {
        visited.add(name);
        set(name, errors[name]);
      }
      const first = Object.keys(fields).find((name) => names.includes(name) && name in errors);
      return first ? fields[first].focus : null;
    },
  };
}
