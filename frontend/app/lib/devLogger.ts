"use client";

type LogDetails = Record<string, unknown> | undefined;

function withMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function log(
  level: "debug" | "log" | "warn" | "error",
  scope: string,
  action: string,
  details?: LogDetails,
) {
  const logger = console[level];
  logger(`[${scope}] ${action}`, details || {});
}

export function logDevStart(scope: string, action: string, details?: LogDetails) {
  log("debug", scope, `${action} start`, details);
}

export function logDevSuccess(scope: string, action: string, details?: LogDetails) {
  log("debug", scope, `${action} success`, details);
}

export function logDevFailure(
  scope: string,
  action: string,
  error: unknown,
  details?: LogDetails,
) {
  // Next.js dev overlay promotes console.error output into runtime issues.
  // These failures are already normalized and handled by callers, so keep
  // them visible without surfacing the red overlay for expected request errors.
  log("warn", scope, `${action} failed`, {
    ...(details || {}),
    message: withMessage(error),
  });
}

export function logDevInfo(scope: string, action: string, details?: LogDetails) {
  log("debug", scope, action, details);
}

export function logDevWarn(scope: string, action: string, details?: LogDetails) {
  log("warn", scope, action, details);
}
