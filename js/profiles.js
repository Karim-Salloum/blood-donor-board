// Which profiles can the visitor switch between?
//
// There are no real accounts. Every profile that is NOT one of the fake seed
// users was registered by this visitor in this browser, so those are "my
// profiles". The fake users (isSeed: true) stay hidden background data.
//
// Pure functions only (no page or storage code), so tests.html can test them.

// The visitor's own profiles, in the order they were registered.
export function myProfiles(users) {
  return users.filter((user) => !user.isSeed);
}

// The "Switch profile" dropdown is only useful when there is a real choice:
//   - 2 or more profiles, or
//   - 1 profile while nobody is being viewed (so you can get back to it).
export function shouldShowProfileSwitcher(users, currentUser) {
  const count = myProfiles(users).length;
  return count >= 2 || (count === 1 && !currentUser);
}
