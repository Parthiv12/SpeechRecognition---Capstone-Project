// validation.ts
// Provides reusable validation helpers for authentication forms (login, signup, forgot password).
// Includes validation for names, email, and passwords using shared rules and patterns,
// and returns user-friendly error messages for UI display.
// file by Sarah 

export const NAME_MIN = 2;
export const NAME_MAX = 30;
export const PASS_MIN = 8;
export const PASS_MAX = 20;

//Patterns for basic validation
const nameRegex = /^[A-Za-z]+(?:[-'][A-Za-z]+)*$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordRegex = new RegExp(
  `^(?=\\S{${PASS_MIN},${PASS_MAX}}$)(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).*$`
);

//for log in validation
export function validateLoginPassword(value: string): string | null {
  if (!value) return "A password is required";
  return null;
}

//for sign up validation--changeded it to first and last name not required upon sign up
export function validateFirstName(value: string): string | null {
  const v = value.trim();
  //if empty still valid
  if (!v) return null;
  if (v.length < NAME_MIN || v.length > NAME_MAX)
    return `The first name must be ${NAME_MIN}-${NAME_MAX} characters`;
  if (!nameRegex.test(v))
    return "Only letters, hyphens, and apostrophes are allowed";
  return null;
}

export function validateLastName(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (v.length < NAME_MIN || v.length > NAME_MAX)
    return `The last name must be ${NAME_MIN}-${NAME_MAX} characters`;
  if (!nameRegex.test(v))
    return "Only letters, hyphens, and apostrophes are allowed";
  return null;
}

export function validateEmail(value: string): string | null {
  const v = value.trim();
  if (!v) return "An email is required";
  if (!emailRegex.test(v)) return "Enter a valid email address (e.g. name@example.com)";
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return "A password is required";
  if (value.includes(" ")) return "The password cannot contain spaces";
  if (value.length < PASS_MIN || value.length > PASS_MAX)
    return `The password must be ${PASS_MIN}-${PASS_MAX} characters`;
  if (!passwordRegex.test(value))
    return "Needs upper, lower, number, and special character";
  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string
): string | null {
  if (!confirmPassword) return null;
  if (password !== confirmPassword) return "The passwords do not match";
  return null;
}