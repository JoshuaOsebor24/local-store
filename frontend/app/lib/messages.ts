"use client";

import messages from "./messages.json";
import type { NormalizedApiError } from "./apiBase";

export const AUTH_MESSAGES = messages.auth;
export const APP_MESSAGES = messages.app;

export function getAuthRequestMessage({
  flow,
  errorDetails,
  status,
}: {
  flow: "login" | "signup";
  errorDetails?: NormalizedApiError;
  status: number;
}) {
  if (errorDetails?.code === "NETWORK_ERROR" || errorDetails?.code === "TIMEOUT") {
    return AUTH_MESSAGES.general.networkError;
  }

  if (
    status >= 500 ||
    errorDetails?.code === "INVALID_JSON" ||
    errorDetails?.code === "UNKNOWN"
  ) {
    return AUTH_MESSAGES.general.serverError;
  }

  if (flow === "signup" && status === 409) {
    return AUTH_MESSAGES.signup.emailExists;
  }

  if (flow === "login" && status === 400) {
    return AUTH_MESSAGES.login.invalidCredentials;
  }

  return flow === "signup"
    ? AUTH_MESSAGES.signup.failed
    : AUTH_MESSAGES.login.failed;
}
