export function getApiBase(): string {
  const envBase = process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")
    : null;

  if (typeof window !== "undefined") {
    const { protocol, hostname } = window.location;
    const candidates = [
      envBase,
      `${protocol}//${hostname}:5050`,
      `${protocol}//${hostname}`,
      "http://localhost:5050",
    ].filter(Boolean) as string[];

    return candidates[0] || "http://localhost:5050";
  }

  return envBase || "http://localhost:5050";
}
