import { apiFetch } from "@/lib/api/client";
import type { CurrentUser, SignInChallenge, SignInInput, VerifyInput } from "@/lib/api/types";

/** POST /auth/sign-in → what the second step asks for. 401 if the email and password don't match. */
export function signIn(input: SignInInput) {
  return apiFetch<SignInChallenge>("/auth/sign-in", { method: "POST", body: input });
}

/** POST /auth/sms → the second step, by SMS instead. */
export function sendSmsCode() {
  return apiFetch<SignInChallenge>("/auth/sms", { method: "POST" });
}

/** POST /auth/verify → the user, signed in. 401 if the code is wrong. */
export function verifyCode(input: VerifyInput) {
  return apiFetch<CurrentUser>("/auth/verify", { method: "POST", body: input });
}

/** POST /auth/sign-out → 204. */
export function signOut() {
  return apiFetch<void>("/auth/sign-out", { method: "POST" });
}
