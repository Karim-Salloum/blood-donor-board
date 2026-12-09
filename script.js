// Grab the elements we need from the page
const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const count = document.getElementById("todo-count");

// Load saved todos from the browser, or start with an empty list
let todos = JSON.parse(localStorage.getItem("todos")) || [];

// Save the current list to the browser so it survives a page refresh
function saveTodos() {
  localStorage.setItem("todos", JSON.stringify(todos));
}

// Rebuild the list on the page from the `todos` array
function renderTodos() {
  list.innerHTML = "";

  todos.forEach((todo, index) => {
    const li = document.createElement("li");
    li.className = "todo-item" + (todo.done ? " completed" : "");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.done;
    checkbox.addEventListener("change", () => {
      todos[index].done = checkbox.checked;
      saveTodos();
      renderTodos();
    });

    const text = document.createElement("span");
    text.textContent = todo.text; // textContent (not innerHTML) keeps user input safe

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "✕";
    deleteBtn.setAttribute("aria-label", "Delete task");
    deleteBtn.addEventListener("click", () => {
      todos.splice(index, 1);
      saveTodos();
      renderTodos();
    });

    li.append(checkbox, text, deleteBtn);
    list.appendChild(li);
  });

  const remaining = todos.filter((t) => !t.done).length;
  count.textContent = todos.length === 0
    ? "Nothing to do. Add a task above!"
    : `${remaining} of ${todos.length} task${todos.length === 1 ? "" : "s"} left`;
}

// Add a new todo when the form is submitted
form.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading

  const text = input.value.trim();
  if (text === "") return;

  todos.push({ text: text, done: false });
  saveTodos();
  renderTodos();

  input.value = "";
  input.focus();
});

// Show the list when the page first loads
renderTodos();
