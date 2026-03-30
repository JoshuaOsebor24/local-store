"use client";

import Link from "next/link";
import { startTransition, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Button from "./Button";
import InlineNotice from "./InlineNotice";
import TextField from "./TextField";
import { apiRequest, getApiBase, buildJsonHeaders } from "../lib/apiBase";
import { useAuthState } from "../lib/auth";
import { logDevFailure, logDevStart, logDevSuccess } from "../lib/devLogger";
import { getUserRoleCapabilities } from "../lib/roles";
import { APP_MESSAGES, AUTH_MESSAGES, getAuthRequestMessage } from "../lib/messages";
import {
  storeStoredSession,
  type StoredUser,
} from "../lib/session";

type Notice = {
  type: "error" | "success";
  text: string;
} | null;

type LoginErrors = {
  email?: string;
  password?: string;
};

type AuthLoginPageProps = {
  brandTitle: string;
  brandSubtitle: string;
  introEyebrow: string;
  introText: string;
  successText: string;
  defaultReturnTo?: string;
  footerPrefix: string;
  footerHref: string;
  footerLinkLabel: string;
  preserveReturnToInFooter?: boolean;
  loginMode?: "default" | "owner";
};

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function getLoginFieldError(field: "email" | "password", value: string) {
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

  return value.length >= 6 ? undefined : "Password must be at least 6 characters.";
}

function resolvePostLoginDestination({
  defaultReturnTo,
  loginMode,
  primaryStoreId,
  requestedReturnTo,
}: {
  defaultReturnTo: string;
  loginMode: "default" | "owner";
  primaryStoreId: number | string | null | undefined;
  requestedReturnTo: string | null;
}) {
  if (requestedReturnTo) {
    return requestedReturnTo;
  }

  if (primaryStoreId !== null && primaryStoreId !== undefined) {
    return `/store/${primaryStoreId}`;
  }

  if (loginMode === "owner") {
    return "/signup";
  }

  return defaultReturnTo;
}

function BrandMark() {
  return (
    <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/10 bg-white/[0.07] text-xl font-semibold text-white shadow-[0_20px_40px_rgba(15,23,42,0.45)] backdrop-blur-xl">
      <span className="absolute inset-0 rounded-[22px] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.32),_transparent_58%)]" />
      <span className="relative">N</span>
    </div>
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

export default function AuthLoginPage({
  brandTitle,
  brandSubtitle,
  introEyebrow,
  introText,
  successText,
  defaultReturnTo = "/",
  footerPrefix,
  footerHref,
  footerLinkLabel,
  preserveReturnToInFooter = false,
  loginMode = "default",
}: AuthLoginPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const requestedReturnTo = searchParams.get("returnTo");
  const returnTo = requestedReturnTo || defaultReturnTo;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedEmail = email.trim();
  const trimmedPassword = password.trim();
  const canSubmit =
    trimmedEmail.length > 0 &&
    trimmedPassword.length >= 6 &&
    !errors.email &&
    !errors.password &&
    !isSubmitting;
  const computedFooterHref =
    preserveReturnToInFooter && returnTo && returnTo !== "/"
      ? `${footerHref}?returnTo=${encodeURIComponent(returnTo)}`
      : footerHref;

  useEffect(() => {
    const token = authState.token;

    if (!token) {
      return;
    }

    let cancelled = false;

    const redirectExistingSession = () => {
      const storedUser = authState.user;
      const primaryStoreId = storedUser?.primary_store_id ?? null;

      if (cancelled) {
        return;
      }

      router.replace(
        resolvePostLoginDestination({
          defaultReturnTo,
          loginMode,
          primaryStoreId,
          requestedReturnTo,
        }),
      );
    };

    redirectExistingSession();

    return () => {
      cancelled = true;
    };
  }, [authState.token, authState.user, defaultReturnTo, loginMode, requestedReturnTo, router]);

  const setFieldValue = (field: "email" | "password", value: string) => {
    if (field === "email") {
      setEmail(value);
    } else {
      setPassword(value);
    }

    setErrors((current) => {
      const next = { ...current };
      const fieldError = getLoginFieldError(field, value);

      if (fieldError) {
        next[field] = fieldError;
      } else {
        delete next[field];
      }

      return next;
    });
    setNotice(null);
  };

  const handleFieldBlur = (field: "email" | "password") => {
    const value = field === "email" ? email : password;

    setErrors((current) => {
      const next = { ...current };
      const fieldError = getLoginFieldError(field, value);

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

    const nextErrors: LoginErrors = {};
    const emailError = getLoginFieldError("email", email);
    const passwordError = getLoginFieldError("password", password);

    if (emailError) {
      nextErrors.email = emailError;
    }

    if (passwordError) {
      nextErrors.password = passwordError;
    }

    setErrors(nextErrors);

    if (emailError || passwordError) {
      setNotice(null);
      return;
    }

    if (!canSubmit) {
      return;
    }

    const normalizedEmail = trimmedEmail.toLowerCase();

    setIsSubmitting(true);
    setNotice(null);
    logDevStart("auth", "login", {
      email: normalizedEmail,
      mode: loginMode,
      requestUrl: `${apiBase}/auth/login`,
    });

    try {
      const requestPath = "/auth/login";
      const result = await apiRequest<{
        message?: string;
        meta?: {
          duration_ms?: number;
          error_source?: string;
        };
        token?: string;
        user?: StoredUser;
      }>(requestPath, {
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
        headers: buildJsonHeaders(),
        method: "POST",
      });

      if (!result.success) {
        logDevFailure("auth", "login", result.error, {
          requestUrl: result.url,
          status: result.status,
        });

        if (result.status === 400) {
          setErrors((current) => ({
            ...current,
            password: AUTH_MESSAGES.login.invalidCredentials,
          }));
          setNotice(null);
          return;
        }

        setNotice({
          type: "error",
          text: getAuthRequestMessage({
            flow: "login",
            errorDetails: result.errorDetails,
            status: result.status,
          }),
        });
        return;
      }

      const payload = result.data;

      const token =
        payload && typeof payload === "object" ? (payload as { token?: unknown }).token : null;
      const user =
        payload && typeof payload === "object"
          ? ((payload as { user?: StoredUser }).user ?? null)
          : null;

      if (typeof token !== "string" || !token || !user) {
        setNotice({
          type: "error",
          text: AUTH_MESSAGES.login.failed,
        });
        return;
      }

      const roleCapabilities = getUserRoleCapabilities(user);
      const primaryStoreId = roleCapabilities.primaryStoreId;

      storeStoredSession(token, {
        ...user,
        isAdmin: roleCapabilities.isAdmin,
        isPro: roleCapabilities.isPro,
        isStoreOwner: roleCapabilities.isStoreOwner,
        primary_store_id: primaryStoreId,
      });
      logDevSuccess("auth", "login", {
        durationMs: payload?.meta?.duration_ms ?? null,
        email: user.email || normalizedEmail,
        requestUrl: result.url,
        status: result.status,
      });
      setNotice({
        type: "success",
        text: successText,
      });

      const nextDestination = resolvePostLoginDestination({
        defaultReturnTo,
        loginMode,
        primaryStoreId,
        requestedReturnTo,
      });

      logDevSuccess("auth", "login redirect", {
        destination: nextDestination,
      });
      startTransition(() => {
        router.replace(nextDestination);
      });
    } catch (error) {
      logDevFailure("auth", "login", error, {
        requestUrl: `${apiBase}/auth/login`,
      });
      setNotice({
        type: "error",
        text: AUTH_MESSAGES.login.failed,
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
        className="relative mx-auto flex min-h-[100svh] w-full max-w-[430px] flex-col justify-center px-4 py-7 sm:px-6"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 24px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 24px)",
        }}
      >
        <div className="fade-slide-card space-y-7">
          <header className="space-y-5 text-center">
            <BrandMark />
            <div className="space-y-2">
              <h1 className="text-4xl font-semibold tracking-tight text-white">
                {brandTitle}
              </h1>
              <p className="mx-auto max-w-xs text-sm leading-6 text-slate-300">
                {brandSubtitle}
              </p>
            </div>
          </header>

          <section className="rounded-[32px] border border-white/10 bg-white/[0.06] p-5 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-2xl sm:p-6">
            <div className="mb-7 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                {introEyebrow}
              </p>
              <p className="text-sm text-slate-300">{introText}</p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-4">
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

                <div className="space-y-2">
                  <TextField
                    id="password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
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

                  <div className="flex justify-end">
                    <a
                      href="mailto:support@neara.app?subject=Neara%20Password%20Reset"
                      className="text-sm font-medium text-sky-200 transition hover:text-white"
                    >
                      Forgot password?
                    </a>
                  </div>
                </div>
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
                {isSubmitting ? "Logging in..." : "Log In"}
              </Button>
            </form>
          </section>

          <p className="pt-1 text-center text-sm text-slate-400">
            {footerPrefix}{" "}
            <Link
              href={computedFooterHref}
              className="font-semibold text-white transition hover:text-sky-200"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
