import type { Metadata } from "next";
import { SignIn } from "@/components/auth/sign-in";

export const metadata: Metadata = { title: "Sign in" };

/* Outside the (app) group: no shell, nothing of the workspace before you're in. */
export default function SignInPage() {
  return <SignIn />;
}
