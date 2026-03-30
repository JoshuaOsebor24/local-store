"use client";

import Link from "next/link";
import {
  startTransition,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Button from "../components/Button";
import InlineNotice from "../components/InlineNotice";
import TextField from "../components/TextField";
import { apiRequest, getApiBase, buildJsonHeaders } from "../lib/apiBase";
import { useAuthState } from "../lib/auth";
import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
  logDevWarn,
} from "../lib/devLogger";
import { APP_MESSAGES, AUTH_MESSAGES, getAuthRequestMessage } from "../lib/messages";
import {
  storeStoredSession,
  type StoredUser,
} from "../lib/session";

type Notice = {
  type: "error" | "success";
  text: string;
} | null;

type RegisterErrors = {
  name?: string;
  email?: string;
  password?: string;
};

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function getRegisterFieldError(
  field: "name" | "email" | "password",
  value: string,
) {
  if (field === "name") {
    return value.trim() ? undefined : "Name is required.";
  }

  if (field === "email") {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      return "Email is required.";
    }

    return isValidEmail(trimmedValue) ? undefined : "Enter a valid email.";
  }

  if (!value.trim()) {
    return "Password is required.";
  }

  return value.length >= 6 ? undefined : "Use a password with at least 6 characters.";
}

function BrandMark() {
  return (
    <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/10 bg-white/[0.07] text-xl font-semibold text-white shadow-[0_20px_40px_rgba(15,23,42,0.45)] backdrop-blur-xl">
      <span className="absolute inset-0 rounded-[22px] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.32),_transparent_58%)]" />
      <span className="relative">N</span>
    </div>
  );
}

function UserIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0 text-slate-500 transition-colors duration-200 group-focus-within:text-sky-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 20a7 7 0 0 1 14 0"
      />
    </svg>
  );
}

function EmailIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0 text-slate-500 transition-colors duration-200 group-focus-within:text-sky-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m5 8 6.09 4.26a1.6 1.6 0 0 0 1.82 0L19 8"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0 text-slate-500 transition-colors duration-200 group-focus-within:text-sky-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 10V7.75a4.5 4.5 0 1 1 9 0V10"
      />
      <rect
        x="4.75"
        y="10"
        width="14.5"
        height="10"
        rx="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 13.75v2.5" />
    </svg>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const returnTo = searchParams.get("returnTo") || "/";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const trimmedPassword = password.trim();
  const canSubmit =
    trimmedName.length > 0 &&
    trimmedEmail.length > 0 &&
    trimmedPassword.length >= 6 &&
    !errors.name &&
    !errors.email &&
    !errors.password &&
    !isSubmitting;

  useEffect(() => {
    const token = authState.token;

    if (token) {
      router.replace(returnTo);
    }
  }, [authState.token, returnTo, router]);

  const setFieldValue = (field: "name" | "email" | "password", value: string) => {
    if (field === "name") {
      setName(value);
    } else if (field === "email") {
      setEmail(value);
    } else {
      setPassword(value);
    }

    setErrors((current) => {
      const next = { ...current };
      const fieldError = getRegisterFieldError(field, value);

      if (fieldError) {
        next[field] = fieldError;
      } else {
        delete next[field];
      }

      return next;
    });
    setNotice(null);
  };

  const handleFieldBlur = (field: "name" | "email" | "password") => {
    const value = field === "name" ? name : field === "email" ? email : password;

    setErrors((current) => {
      const next = { ...current };
      const fieldError = getRegisterFieldError(field, value);

      if (fieldError) {
        next[field] = fieldError;
      } else {
        delete next[field];
      }

      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    logDevStart("auth", "signup", {
      email: trimmedEmail.toLowerCase(),
      returnTo,
      requestUrl: `${apiBase}/auth/signup`,
    });

    const nextErrors: RegisterErrors = {};
    const nameError = getRegisterFieldError("name", name);
    const emailError = getRegisterFieldError("email", email);
    const passwordError = getRegisterFieldError("password", password);

    if (nameError) {
      nextErrors.name = nameError;
    }

    if (emailError) {
      nextErrors.email = emailError;
    }

    if (passwordError) {
      nextErrors.password = passwordError;
    }

    setErrors(nextErrors);

    if (nameError || emailError || passwordError) {
      setNotice(null);
      logDevWarn("auth", "signup validation blocked", {
        reason: "invalid form fields",
      });
      return;
    }

    if (!canSubmit) {
      logDevWarn("auth", "signup validation blocked", {
        reason: "submit disabled",
      });
      return;
    }

    const normalizedEmail = trimmedEmail.toLowerCase();

    setIsSubmitting(true);
    setNotice(null);
    logDevInfo("auth", "signup validation passed", {
      email: normalizedEmail,
    });

    try {
      const requestPath = "/auth/signup";
      const signupResult = await apiRequest<{
        message?: string;
        meta?: {
          completedSteps?: string[];
          duration_ms?: number;
          error_source?: string;
        };
        token?: string;
        user?: StoredUser;
      }>(requestPath, {
        body: JSON.stringify({
          name: trimmedName,
          email: normalizedEmail,
          password,
        }),
        headers: buildJsonHeaders(),
        method: "POST",
      });

      const signupPayload = signupResult.success ? signupResult.data : undefined;

      logDevSuccess("auth", "signup response", {
        durationMs: signupPayload?.meta?.duration_ms ?? null,
        requestUrl: signupResult.url,
        status: signupResult.status,
      });

      if (!signupResult.success) {
        logDevFailure("auth", "signup", signupResult.error, {
          requestUrl: signupResult.url,
          status: signupResult.status,
        });

        if (signupResult.status === 409) {
          setErrors((current) => ({
            ...current,
            email: AUTH_MESSAGES.signup.emailExists,
          }));
          setNotice(null);
          return;
        }

        setNotice({
          type: "error",
          text: getAuthRequestMessage({
            flow: "signup",
            errorDetails: signupResult.errorDetails,
            status: signupResult.status,
          }),
        });
        return;
      }

      const token =
        signupPayload && typeof signupPayload === "object"
          ? (signupPayload as { token?: unknown }).token
          : null;
      const user =
        signupPayload && typeof signupPayload === "object"
          ? ((signupPayload as { user?: StoredUser }).user ?? null)
          : null;

      if (typeof token !== "string" || !token || !user) {
        throw new Error("Signup response was missing a session.");
      }

      logDevSuccess("auth", "signup", {
        durationMs: signupPayload?.meta?.duration_ms ?? null,
        email: user.email || normalizedEmail,
        requestUrl: signupResult.url,
        status: signupResult.status,
      });
      storeStoredSession(token, user);
      logDevSuccess("auth", "signup redirect", {
        destination: "/",
      });
      setNotice({
        type: "success",
        text: AUTH_MESSAGES.signup.success,
      });

      startTransition(() => {
        router.replace("/");
      });
    } catch (error) {
      logDevFailure("auth", "signup", error, {
        email: normalizedEmail,
        requestUrl: `${apiBase}/auth/signup`,
      });
      setNotice({
        type: "error",
        text: AUTH_MESSAGES.signup.failed,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!authState.hydrated) {
    return (
      <main className="relative flex min-h-[100svh] items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0b1220_48%,_#020617_100%)] px-4 text-white">
        <p className="text-sm text-slate-300">{APP_MESSAGES.loading}</p>
      </main>
    );
  }

  return (
    <main className="relative min-h-[100svh] overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),radial-gradient(circle_at_bottom,_rgba(37,99,235,0.18),_transparent_34%),linear-gradient(180deg,_#020617_0%,_#0b1220_48%,_#020617_100%)] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.04)_0%,transparent_42%,transparent_58%,rgba(255,255,255,0.03)_100%)]" />
      <div className="pointer-events-none absolute left-1/2 top-20 h-56 w-56 -translate-x-1/2 rounded-full bg-sky-400/10 blur-3xl" />

      <div
        className="relative mx-auto flex min-h-[100svh] w-full max-w-[430px] flex-col justify-center px-4 py-6 sm:px-6"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 24px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 24px)",
        }}
      >
        <div className="fade-slide-card space-y-6">
          <header className="space-y-4 text-center">
            <BrandMark />
            <div className="space-y-2">
              <h1 className="text-4xl font-semibold tracking-tight text-white">
                Neara
              </h1>
              <p className="mx-auto max-w-xs text-sm leading-6 text-slate-300">
                Create your account and find stores near you
              </p>
            </div>
          </header>

          <section className="rounded-[32px] border border-white/10 bg-white/[0.06] p-5 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-2xl sm:p-6">
            <div className="mb-6 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Get started
              </p>
              <p className="text-sm text-slate-300">
                Create your account. Upgrade to Pro later from your profile.
              </p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-4">
                <TextField
                  id="name"
                  label="Name"
                  autoComplete="name"
                  icon={<UserIcon />}
                  placeholder="Enter your name"
                  value={name}
                  onBlur={() => handleFieldBlur("name")}
                  onChange={(value) => setFieldValue("name", value)}
                  error={errors.name}
                />

                <TextField
                  id="email"
                  label="Email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  icon={<EmailIcon />}
                  placeholder="Enter your email"
                  value={email}
                  onBlur={() => handleFieldBlur("email")}
                  onChange={(value) => setFieldValue("email", value)}
                  error={errors.email}
                />

                <TextField
                  id="password"
                  label="Password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  icon={<LockIcon />}
                  placeholder="Enter your password"
                  value={password}
                  onBlur={() => handleFieldBlur("password")}
                  onChange={(value) => setFieldValue("password", value)}
                  error={errors.password}
                  trailing={
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="rounded-full px-2 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 transition hover:text-sky-200 active:scale-95"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  }
                />
              </div>

              {notice ? (
                <InlineNotice tone={notice.type === "error" ? "error" : "success"}>
                  {notice.text}
                </InlineNotice>
              ) : null}

              <Button
                type="submit"
                disabled={!canSubmit}
                fullWidth
                className="mt-5 shadow-[0_16px_40px_rgba(255,255,255,0.14)] disabled:bg-white/20 disabled:text-slate-500 disabled:shadow-none"
              >
                {isSubmitting ? "Creating account..." : "Create account"}
              </Button>
            </form>
          </section>

          <div className="space-y-3 text-center">
            <p className="text-sm text-slate-400">
              Already have an account?{" "}
              <Link
                href={`/login${returnTo !== "/" ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`}
                className="font-semibold text-white transition hover:text-sky-200"
              >
                Log in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
