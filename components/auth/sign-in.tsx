"use client";

import { ArrowLeft, Building2, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { SignInChallenge } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { useSignIn, useSmsCode, useVerifyCode } from "@/lib/queries/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A wall of bricks, a few of them laid: decoration for the brand side. */
const BRICKS = ["0100010", "0001000", "1000001", "0010100", "0000010"];

/**
 * The sign-in page: a work email and password, then a code from an
 * authenticator app (or by SMS). Brand on one side, the form on the other;
 * on a phone, just the form.
 */
export function SignIn() {
  const [challenge, setChallenge] = useState<{ email: string; challenge: SignInChallenge } | null>(
    null,
  );

  return (
    <div className="flex min-h-dvh bg-surface text-ink">
      <aside
        aria-label="About Brick By Brick"
        className="hidden flex-1 flex-col justify-between gap-10 border-r border-line bg-surface-muted p-12 lg:flex"
      >
        <span className="flex items-center gap-3 text-lg font-semibold">
          <LogoMark className="size-7" />
          Brick By Brick
        </span>
        <div className="flex max-w-120 flex-col gap-3.5">
          <h2 className="text-5xl leading-[1.1] font-semibold tracking-[-0.025em]">
            Every site, store and invoice in one place.
          </h2>
          <p className="text-lg text-ink-2">
            Projects, stock, plant, people and payments: the same numbers in the office and on site.
          </p>
        </div>
        <div aria-hidden="true" className="flex flex-col gap-2">
          {BRICKS.map((row, index) => (
            <div key={index} className={cn("flex gap-2", index % 2 === 1 && "-ml-13")}>
              {row.split("").map((laid, brick) => (
                <span
                  key={brick}
                  className={cn(
                    "h-10 w-24 rounded-md border border-line-strong",
                    laid === "1" && "border-data bg-data",
                  )}
                />
              ))}
            </div>
          ))}
        </div>
        <span className="text-sm text-ink-3">© Brick By Brick</span>
      </aside>

      <main className="flex w-full flex-col gap-8 px-4 py-6 sm:px-10 lg:w-[34rem] lg:shrink-0 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 font-semibold lg:invisible">
            <LogoMark className="size-6" />
            Brick By Brick
          </span>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-100 flex-1 flex-col justify-center gap-6">
          {challenge ? (
            <CodeStep
              email={challenge.email}
              challenge={challenge.challenge}
              onChallenge={(next) => setChallenge({ email: challenge.email, challenge: next })}
              onBack={() => setChallenge(null)}
            />
          ) : (
            <PasswordStep onChallenge={(email, next) => setChallenge({ email, challenge: next })} />
          )}
        </div>
        <p className="text-center text-xs text-ink-3">
          Protected by 2-step verification · Every sign-in is recorded in the audit log
        </p>
      </main>
    </div>
  );
}

function PasswordStep({
  onChallenge,
}: {
  onChallenge: (email: string, challenge: SignInChallenge) => void;
}) {
  const signIn = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = {
      email: !email.trim()
        ? "Enter your work email."
        : EMAIL.test(email.trim())
          ? undefined
          : "Enter an email address, like you@company.com.",
      password: password ? undefined : "Enter your password.",
    };
    if (found.email || found.password) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    signIn.mutate(
      { email: email.trim(), password, keepSignedIn: keep },
      {
        onSuccess: (challenge) => onChallenge(email.trim(), challenge),
        onError: (error) =>
          setRefusal(
            error instanceof ApiError ? error.message : "Couldn't reach the server. Try again.",
          ),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-semibold">Sign in</h1>
        <p className="mt-1.5 text-base text-ink-3">
          Use the work email your administrator invited.
        </p>
      </div>
      <Field label="Work email" error={errors.email}>
        <Input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((current) => ({ ...current, email: undefined }));
          }}
        />
      </Field>
      <Field label="Password" error={errors.password}>
        <InputGroup>
          <InputGroupInput
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, password: undefined }));
            }}
          />
          <InputGroupAddon>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((current) => !current)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </InputGroupAddon>
        </InputGroup>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 text-md">
          <Checkbox checked={keep} onCheckedChange={(checked) => setKeep(checked === true)} />
          Keep me signed in on this device
        </label>
        <Button
          variant="link"
          onClick={() => toast("Ask your administrator to reset it: they'll send a link.")}
        >
          Forgot password?
        </Button>
      </div>
      {refusal && (
        <Alert tone="danger" role="alert" title="You're not signed in">
          {refusal}
        </Alert>
      )}
      <Button type="submit" variant="primary" loading={signIn.isPending}>
        Continue
      </Button>
      <div className="flex items-center gap-3 text-sm text-ink-3 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or
      </div>
      <Button onClick={() => toast("Company sign-on is set up by an administrator in Settings.")}>
        <Building2 />
        Continue with company sign-on
      </Button>
      <p className="text-center text-sm text-ink-3">
        New here? Ask your administrator for an invite.
      </p>
      <p className="rounded-lg border border-dashed border-line-strong px-3.5 py-2.5 text-sm text-ink-3">
        Until the backend exists, sign-in is a stand-in: use adaeze.okafor@brickbybrick.example, any
        password of 8 or more characters, then any 6-digit code.
      </p>
    </form>
  );
}

function CodeStep({
  email,
  challenge,
  onChallenge,
  onBack,
}: {
  email: string;
  challenge: SignInChallenge;
  onChallenge: (challenge: SignInChallenge) => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const verify = useVerifyCode();
  const sms = useSmsCode();
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    verify.mutate(
      { code, trustDevice: trust },
      {
        onSuccess: (user) => {
          toast.success(`Signed in as ${user.name}`);
          router.push("/");
        },
        onError: (error) => {
          setCode("");
          setRefusal(
            error instanceof ApiError ? error.message : "Couldn't reach the server. Try again.",
          );
        },
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Button variant="ghost" className="self-start px-0" onClick={onBack}>
        <ArrowLeft />
        Use a different account
      </Button>
      <div>
        <h1 className="text-3xl font-semibold">Enter your code</h1>
        <p className="mt-1.5 text-base text-ink-3">
          {challenge.method === "sms"
            ? `We sent a code by SMS to the number ending ${challenge.phoneEnding}.`
            : `Open your authenticator app and enter the code for ${email}.`}
        </p>
      </div>
      <Field label="6-digit code">
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="······"
          className="text-center font-mono text-2xl tracking-[0.5em]"
          value={code}
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
            setRefusal(null);
          }}
        />
      </Field>
      <label className="flex items-center gap-2.5 text-md">
        <Checkbox checked={trust} onCheckedChange={(checked) => setTrust(checked === true)} />
        Trust this device for 30 days
      </label>
      {refusal && (
        <Alert tone="danger" role="alert" title="Not signed in yet">
          {refusal}
        </Alert>
      )}
      <Button type="submit" variant="primary" disabled={code.length < 6} loading={verify.isPending}>
        Verify and continue
      </Button>
      <Button
        variant="link"
        className="self-center"
        loading={sms.isPending}
        onClick={() =>
          sms.mutate(undefined, {
            onSuccess: (next) => {
              onChallenge(next);
              toast.success(`Code sent to the number ending ${next.phoneEnding}`);
            },
          })
        }
      >
        {challenge.method === "sms" ? "Resend code" : "Send a code by SMS instead"}
      </Button>
    </form>
  );
}
