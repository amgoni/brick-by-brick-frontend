import type { SignInChallenge } from "@/lib/api/types";
import { HttpError, invalid, isRecord, type Router } from "../router";

/*
 * Stand-in sign-in, so the screens can be built and tried. There's no
 * session: every page is open whatever happens here. How the real backend
 * keeps people signed in (cookies or tokens) is still to decide.
 */
export function registerAuthRoutes(router: Router) {
  router.post("/auth/sign-in", ({ db, body }): SignInChallenge => {
    if (!isRecord(body)) invalid("Send the sign-in as a JSON object.");
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) invalid("Enter your work email and password to continue.");
    // One message for both, so nobody can learn which emails have accounts.
    if (email !== db.currentUser.email.toLowerCase() || password.length < 8) {
      throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
    }
    return { method: "authenticator", phoneEnding: null };
  });

  router.post("/auth/sms", (): SignInChallenge => ({ method: "sms", phoneEnding: "7781" }));

  router.post("/auth/verify", ({ db, body }) => {
    const code = isRecord(body) && typeof body.code === "string" ? body.code : "";
    if (!/^\d{6}$/.test(code)) {
      throw new HttpError(401, "invalid_code", "That code didn't work. Check it and try again.");
    }
    return db.currentUser;
  });

  router.post("/auth/sign-out", () => undefined);
}
