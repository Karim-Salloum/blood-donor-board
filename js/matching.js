// Blood type compatibility chart and matching logic.
// The compatibility chart and matching are filled in at step 10.

// The eight blood types, written the way they are stored ("O-", not "O−").
// The registration form and its validation use this list, so nobody can
// register with a blood type that doesn't exist.
export const BLOOD_TYPES = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];

// Blood types are stored as "O-", but shown with a real minus sign: "O−".
export function formatBloodType(bloodType) {
  return bloodType.replace("-", "−");
}
