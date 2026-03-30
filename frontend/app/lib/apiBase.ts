import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
  logDevWarn,
} from "./devLogger";

export const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5050";

const DEFAULT_API_REQUEST_TIMEOUT_MS = 7000;
const GET_REQUEST_CACHE_TTL_MS = 30_000;
const CLIENT_ERROR_STATUS = 599;
const MAX_GET_RETRY_ATTEMPTS = 2;

export type ApiRequestKind =
  | "auth"
  | "chat"
  | "search"
  | "search-preview"
  | "store"
  | "saved"
  | "profile"
  | "default";

export type ApiErrorCode =
  | "ABORTED"
  | "HTTP_ERROR"
  | "INVALID_JSON"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "UNKNOWN";

export type NormalizedApiError = {
  code: ApiErrorCode;
  message: string;
  method: string;
  requestKind: ApiRequestKind;
  retriable: boolean;
  retryAttempt: number;
  status: number;
  url: string;
};

export type ApiResponse<T> =
  | {
      success: true;
      data: T;
      error?: undefined;
      errorDetails?: undefined;
      status: number;
      url: string;
    }
  | {
      success: false;
      data?: undefined;
      error: string;
      errorDetails: NormalizedApiError;
      status: number;
      url: string;
    };

type JsonApiResult<T> = {
  apiBase: string,
  payload: T | null,
  response: Response,
};

type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

type InternalApiResult<T> = {
  body: T | null;
  error: NormalizedApiError | null;
  ok: boolean;
  status: number;
  url: string;
};

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function normalizeApiPath(path: string) {
  return path.startsWith("/") ? path : `/${path}`;
}

function buildApiUrl(path: string) {
  return `${BASE_URL}${normalizeApiPath(path)}`;
}

function shouldLogRuntimeRequestUrl(requestKind: ApiRequestKind, path: string) {
  const normalizedPath = normalizeApiPath(path);

  if (requestKind === "auth" || requestKind === "search" || requestKind === "search-preview") {
    return true;
  }

  return normalizedPath.startsWith("/auth/login") || normalizedPath.startsWith("/auth/signup");
}

function inferRequestKind(path: string, method: string): ApiRequestKind {
  const normalizedPath = normalizeApiPath(path);
  const normalizedMethod = method.toUpperCase();

  if (normalizedPath.startsWith("/auth/login") || normalizedPath.startsWith("/auth/signup")) {
    return "auth";
  }

  if (normalizedPath.startsWith("/auth/me") || normalizedPath.startsWith("/profile")) {
    return "profile";
  }

  if (normalizedPath.startsWith("/chats")) {
    return "chat";
  }

  if (normalizedPath.startsWith("/saved-stores")) {
    return "saved";
  }

  if (
    normalizedPath.startsWith("/stores") ||
    normalizedPath.startsWith("/products")
  ) {
    return "store";
  }

  if (normalizedPath.startsWith("/search")) {
    return normalizedPath.includes("preview=1") ? "search-preview" : "search";
  }

  if (normalizedMethod === "POST" || normalizedMethod === "PUT" || normalizedMethod === "DELETE") {
    return "default";
  }

  return "default";
}

function resolveTimeoutMs(
  requestKind: ApiRequestKind,
  timeoutMs?: number,
) {
  if (typeof timeoutMs === "number" && Number.isFinite(timeoutMs) && timeoutMs > 0) {
    return timeoutMs;
  }

  switch (requestKind) {
    case "auth":
      return 8000;
    case "chat":
      return 5000;
    case "search-preview":
      return 3500;
    case "search":
      return 6000;
    case "store":
      return 10000;
    case "saved":
    case "profile":
      return 8000;
    default:
      return DEFAULT_API_REQUEST_TIMEOUT_MS;
  }
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function buildAbortError() {
  return new DOMException("The request was aborted.", "AbortError");
}

function buildApiTimeoutError(url: string, timeoutMs: number) {
  return new Error(`Request timed out after ${timeoutMs}ms for ${url}.`);
}

function buildJsonError(status: number, url: string) {
  return `Invalid JSON response from ${url} (status ${status}).`;
}

function buildHttpError(status: number, body: unknown) {
  if (body && typeof body === "object") {
    const message =
      typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : typeof (body as { message?: unknown }).message === "string"
          ? (body as { message: string }).message
          : null;

    if (message) {
      return message;
    }
  }

  return `Request failed with status ${status}.`;
}

function isExpectedAuthStateResponse(
  path: string,
  requestKind: ApiRequestKind,
  status: number,
  body: unknown,
) {
  if (status !== 401 && status !== 403) {
    return false;
  }

  const normalizedPath = normalizeApiPath(path);
  const isAuthCheckPath =
    normalizedPath === "/me" ||
    normalizedPath.startsWith("/auth/me") ||
    normalizedPath.startsWith("/stores/owner/me");

  if (!isAuthCheckPath && requestKind !== "profile") {
    return false;
  }

  if (!body || typeof body !== "object") {
    return false;
  }

  const message =
    typeof (body as { error?: unknown }).error === "string"
      ? (body as { error: string }).error
      : typeof (body as { message?: unknown }).message === "string"
        ? (body as { message: string }).message
        : "";

  return message === "Not authenticated";
}

function pruneExpiredCacheEntries() {
  const now = Date.now();

  for (const [key, entry] of responseCache.entries()) {
    if (entry.expiresAt <= now) {
      responseCache.delete(key);
    }
  }
}

function buildRequestCacheKey(
  method: string,
  path: string,
  headers?: HeadersInit,
) {
  const normalizedHeaders = new Headers(headers);
  const authorization = normalizedHeaders.get("Authorization") || "";

  return JSON.stringify({
    authorization,
    method,
    path: normalizeApiPath(path),
  });
}

function readCacheKey(key: string) {
  try {
    return JSON.parse(key) as {
      authorization?: string;
      method?: string;
      path?: string;
    };
  } catch {
    return null;
  }
}

function buildNormalizedApiError({
  code,
  message,
  method,
  requestKind,
  retryAttempt = 0,
  status = CLIENT_ERROR_STATUS,
  url,
}: {
  code: ApiErrorCode;
  message: string;
  method: string;
  requestKind: ApiRequestKind;
  retryAttempt?: number;
  status?: number;
  url: string;
}): NormalizedApiError {
  return {
    code,
    message,
    method,
    requestKind,
    retriable:
      method === "GET" &&
      (code === "NETWORK_ERROR" || code === "TIMEOUT"),
    retryAttempt,
    status,
    url,
  };
}

function isInternalApiResult<T>(value: unknown): value is InternalApiResult<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    "status" in value &&
    "url" in value
  );
}

function isSafeRetryCandidate(
  error: NormalizedApiError,
  method: string,
  retryAttempt: number,
) {
  return (
    method === "GET" &&
    error.retriable &&
    retryAttempt < MAX_GET_RETRY_ATTEMPTS
  );
}

function waitBeforeRetry(retryAttempt: number) {
  const delayMs = retryAttempt === 0 ? 250 : 500;
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

function withExternalAbort<T>(promise: Promise<T>, signal?: AbortSignal) {
  if (!signal) {
    return promise;
  }

  if (signal.aborted) {
    return Promise.reject(buildAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const handleAbort = () => {
      signal.removeEventListener("abort", handleAbort);
      reject(buildAbortError());
    };

    signal.addEventListener("abort", handleAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener("abort", handleAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", handleAbort);
        reject(error);
      },
    );
  });
}

export function getCachedOrFetch<T>(key: string, fetchFn: () => Promise<T>) {
  pruneExpiredCacheEntries();

  const cachedEntry = responseCache.get(key);
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return Promise.resolve(cachedEntry.value as T);
  }

  const existingRequest = inFlightRequests.get(key);
  if (existingRequest) {
    return existingRequest as Promise<T>;
  }

  const requestPromise = Promise.resolve()
    .then(fetchFn)
    .then((value) => {
      responseCache.set(key, {
        expiresAt: Date.now() + GET_REQUEST_CACHE_TTL_MS,
        value,
      });
      return value;
    })
    .catch((error) => {
      responseCache.delete(key);
      throw error;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}

export function clearApiRequestCache() {
  responseCache.clear();
  inFlightRequests.clear();
}

export function invalidateApiRequestCacheByPath(pathPrefix: string) {
  const normalizedPrefix = normalizeApiPath(pathPrefix);

  for (const key of responseCache.keys()) {
    const cacheKey = readCacheKey(key);

    if (cacheKey?.path?.startsWith(normalizedPrefix)) {
      responseCache.delete(key);
    }
  }

  for (const key of inFlightRequests.keys()) {
    const cacheKey = readCacheKey(key);

    if (cacheKey?.path?.startsWith(normalizedPrefix)) {
      inFlightRequests.delete(key);
    }
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
) {
  const method = init.method || "GET";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const abortFromExternal = () => {
    controller.abort();
  };

  externalSignal?.addEventListener("abort", abortFromExternal);

  try {
    logDevStart("api", "request", {
      method,
      url,
    });

    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (externalSignal?.aborted) {
      throw buildAbortError();
    }

    if (isAbortError(error)) {
      throw buildApiTimeoutError(url, timeoutMs);
    }

    if (error instanceof TypeError) {
      logDevFailure("api", "network request", error, {
        method,
        url,
      });
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}

async function safeParseJson<T>(response: Response) {
  const text = await response.text().catch(() => "");

  if (!text.trim()) {
    return {
      error: null,
      parsed: null as T | null,
    };
  }

  try {
    return {
      error: null,
      parsed: JSON.parse(text) as T,
    };
  } catch {
    return {
      error: buildJsonError(response.status, response.url),
      parsed: null as T | null,
    };
  }
}

async function performApiRequest<T>(
  path: string,
  {
    body,
    headers,
    method = "GET",
    requestKind,
    signal,
    timeoutMs,
  }: {
    body?: BodyInit;
    headers?: HeadersInit;
    method?: string;
    requestKind?: ApiRequestKind;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<InternalApiResult<T>> {
  const normalizedMethod = method.toUpperCase();
  const url = buildApiUrl(path);
  const resolvedRequestKind = requestKind ?? inferRequestKind(path, normalizedMethod);
  const shouldCacheGetRequest =
    normalizedMethod === "GET" && resolvedRequestKind !== "chat";
  const resolvedTimeoutMs = resolveTimeoutMs(resolvedRequestKind, timeoutMs);

  const execute = async (
    requestSignal?: AbortSignal,
    retryAttempt = 0,
  ): Promise<InternalApiResult<T>> => {
    try {
      if (shouldLogRuntimeRequestUrl(resolvedRequestKind, path)) {
        console.log("[runtime-api] request url", {
          apiBase: BASE_URL,
          method: normalizedMethod,
          path: normalizeApiPath(path),
          requestKind: resolvedRequestKind,
          retryAttempt,
          url,
        });
      }

      const response = await fetchWithTimeout(
        url,
        {
          body,
          cache: "no-store",
          headers,
          method: normalizedMethod,
        },
        resolvedTimeoutMs,
        requestSignal,
      );

      logDevSuccess("api", "response", {
        method: normalizedMethod,
        requestKind: resolvedRequestKind,
        retryAttempt,
        status: response.status,
        url,
      });

      const { parsed, error: parseError } = await safeParseJson<T>(response);

      if (parseError) {
        const errorDetails = buildNormalizedApiError({
          code: "INVALID_JSON",
          message: parseError,
          method: normalizedMethod,
          requestKind: resolvedRequestKind,
          retryAttempt,
          status: response.status,
          url,
        });

        logDevFailure("api", "invalid json", parseError, {
          method: normalizedMethod,
          requestKind: resolvedRequestKind,
          retryAttempt,
          status: response.status,
          url,
        });

        return {
          body: null,
          error: errorDetails,
          ok: false,
          status: response.status,
          url,
        };
      }

      if (!response.ok) {
        const errorMessage = buildHttpError(response.status, parsed);
        const errorDetails = buildNormalizedApiError({
          code: "HTTP_ERROR",
          message: errorMessage,
          method: normalizedMethod,
          requestKind: resolvedRequestKind,
          retryAttempt,
          status: response.status,
          url,
        });
        if (
          isExpectedAuthStateResponse(
            path,
            resolvedRequestKind,
            response.status,
            parsed,
          )
        ) {
          logDevWarn("api", "request handled auth state", {
            method: normalizedMethod,
            requestKind: resolvedRequestKind,
            retryAttempt,
            status: response.status,
            url,
            message: errorMessage,
          });
        } else {
          logDevFailure("api", "request", errorMessage, {
            method: normalizedMethod,
            requestKind: resolvedRequestKind,
            retryAttempt,
            status: response.status,
            url,
          });
        }

        return {
          body: parsed,
          error: errorDetails,
          ok: false,
          status: response.status,
          url,
        };
      }

      return {
        body: parsed,
        error: null,
        ok: true,
        status: response.status,
        url,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }

      const errorDetails = buildNormalizedApiError({
        code:
          error instanceof Error && error.message.includes("timed out")
            ? "TIMEOUT"
            : error instanceof TypeError
              ? "NETWORK_ERROR"
              : "UNKNOWN",
        message:
          error instanceof Error
            ? error.message
            : "The request failed before a response was received.",
        method: normalizedMethod,
        requestKind: resolvedRequestKind,
        retryAttempt,
        url,
      });

      if (isSafeRetryCandidate(errorDetails, normalizedMethod, retryAttempt)) {
        logDevInfo("api", "retry", {
          code: errorDetails.code,
          method: normalizedMethod,
          nextAttempt: retryAttempt + 1,
          requestKind: resolvedRequestKind,
          timeoutMs: resolvedTimeoutMs,
          url,
        });
        await waitBeforeRetry(retryAttempt);
        return execute(requestSignal, retryAttempt + 1);
      }

      logDevFailure("api", "request error", errorDetails.message, {
        code: errorDetails.code,
        method: normalizedMethod,
        requestKind: resolvedRequestKind,
        retryAttempt,
        url,
      });

      return {
        body: null,
        error: errorDetails,
        ok: false,
        status: CLIENT_ERROR_STATUS,
        url,
      };
    }
  };

  if (!shouldCacheGetRequest) {
    return execute(signal);
  }

  const cacheKey = buildRequestCacheKey(normalizedMethod, path, headers);
  const cachedRequest = getCachedOrFetch(cacheKey, async () => {
    const nextResult = await execute();

    if (!nextResult.ok) {
      throw nextResult;
    }

    return nextResult;
  });

  let result: InternalApiResult<T>;

  try {
    result = await withExternalAbort(cachedRequest, signal);
  } catch (error) {
    if (isInternalApiResult<T>(error)) {
      result = error;
    } else {
      throw error;
    }
  }

  if (!result.ok) {
    invalidateApiRequestCacheByPath(path);
  }

  return result as InternalApiResult<T>;
}

export function getApiBaseCandidates() {
  return [BASE_URL];
}

export function getApiBase() {
  return BASE_URL;
}

export function buildJsonHeaders(headers?: HeadersInit) {
  const nextHeaders = new Headers(headers);
  nextHeaders.set("Content-Type", "application/json");
  return nextHeaders;
}

export async function apiRequest<T>(
  path: string,
  options?: {
    body?: BodyInit;
    headers?: HeadersInit;
    method?: string;
    requestKind?: ApiRequestKind;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<ApiResponse<T>> {
  const result = await performApiRequest<T>(path, options);

  if (!result.ok) {
    return {
      error: result.error?.message || "Request failed.",
      errorDetails: result.error || buildNormalizedApiError({
        code: "UNKNOWN",
        message: "Request failed.",
        method: options?.method?.toUpperCase() || "GET",
        requestKind: options?.requestKind ?? inferRequestKind(path, options?.method?.toUpperCase() || "GET"),
        status: result.status,
        url: result.url,
      }),
      status: result.status,
      success: false,
      url: result.url,
    };
  }

  return {
    data: result.body as T,
    status: result.status,
    success: true,
    url: result.url,
  };
}

export async function requestJsonApiWithFallback<T>(
  path: string,
  options?: {
    apiBase?: string;
    body?: BodyInit;
    headers?: HeadersInit;
    logLabel?: string;
    method?: string;
    requestKind?: ApiRequestKind;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<JsonApiResult<T>> {
  const result = await performApiRequest<T>(path, options);
  const payload =
    result.body ??
    (result.error
      ? ({ error: result.error, message: result.error } as T)
      : null);

  return {
    apiBase: BASE_URL,
    payload,
    response: new Response(payload === null ? null : JSON.stringify(payload), {
      headers: {
        "Content-Type": "application/json",
      },
      status: result.status,
    }),
  };
}
