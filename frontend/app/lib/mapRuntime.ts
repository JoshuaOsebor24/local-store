"use client";

export type Coordinates = {
  lat: number;
  lng: number;
};

export type MapPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "unavailable";

export type BrowserLocationResult = {
  coordinates: Coordinates | null;
  permission: MapPermissionState;
  error: string | null;
};

export type MapTileProvider = {
  id: "mapbox" | "osm";
  attribution: string;
  url: string;
  tileSize: number;
  zoomOffset: number;
};

const DEFAULT_LAGOS_COORDINATES = Object.freeze({
  lat: 6.60184,
  lng: 3.35149,
}) satisfies Coordinates;

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ?? "";
const LAST_KNOWN_BROWSER_LOCATION_KEY = "neara-last-known-browser-location:v1";

export const DEFAULT_MAP_COORDINATES: Coordinates = { ...DEFAULT_LAGOS_COORDINATES };
export const DEFAULT_MAP_ZOOM = 14;
export const DEFAULT_PICKER_ZOOM = 15;
export const MAP_TILE_LOAD_TIMEOUT_MS = 5000;
export const MAPBOX_TILE_STYLE_URL = `https://api.mapbox.com/styles/v1/mapbox/navigation-day-v1/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`;

function isDevelopmentEnvironment() {
  return process.env.NODE_ENV !== "production";
}

function normalizeRawCoordinate(value: string | number | null | undefined) {
  if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) {
      return null;
    }

    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  return null;
}

export function normalizeLatitude(value: string | number | null | undefined) {
  const numeric = normalizeRawCoordinate(value);

  if (numeric === null || numeric < -90 || numeric > 90) {
    return null;
  }

  return numeric;
}

export function normalizeLongitude(value: string | number | null | undefined) {
  const numeric = normalizeRawCoordinate(value);

  if (numeric === null || numeric < -180 || numeric > 180) {
    return null;
  }

  return numeric;
}

export function normalizeCoordinates(
  value:
    | Coordinates
    | {
        lat?: string | number | null;
        lng?: string | number | null;
      }
    | null
    | undefined,
) {
  if (!value) {
    return null;
  }

  const lat = normalizeLatitude(value.lat);
  const lng = normalizeLongitude(value.lng);

  if (lat === null || lng === null) {
    return null;
  }

  return { lat, lng } satisfies Coordinates;
}

export function normalizeCoordinatesFromLatLng(
  latitude: string | number | null | undefined,
  longitude: string | number | null | undefined,
) {
  const lat = normalizeLatitude(latitude);
  const lng = normalizeLongitude(longitude);

  if (lat === null || lng === null) {
    return null;
  }

  return { lat, lng } satisfies Coordinates;
}

export function toLeafletLatLng(coordinates: Coordinates): [number, number] {
  return [coordinates.lat, coordinates.lng];
}

export function formatCoordinates(coordinates: Coordinates | null) {
  if (!coordinates) {
    return "unavailable";
  }

  return `${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`;
}

export function readStoredBrowserLocation() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(LAST_KNOWN_BROWSER_LOCATION_KEY);

    if (!rawValue) {
      return null;
    }

    return normalizeCoordinates(JSON.parse(rawValue));
  } catch {
    return null;
  }
}

export function writeStoredBrowserLocation(coordinates: Coordinates) {
  if (typeof window === "undefined") {
    return;
  }

  const normalizedCoordinates = normalizeCoordinates(coordinates);

  if (!normalizedCoordinates) {
    return;
  }

  try {
    window.localStorage.setItem(
      LAST_KNOWN_BROWSER_LOCATION_KEY,
      JSON.stringify(normalizedCoordinates),
    );
  } catch {
    // Ignore localStorage failures so map rendering never depends on storage.
  }
}

export function createMapTileProviders() {
  const providers: MapTileProvider[] = [
    {
      id: "osm",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      tileSize: 256,
      zoomOffset: 0,
    },
  ];

  if (MAPBOX_TOKEN.startsWith("pk.")) {
    providers.push({
      id: "mapbox",
      attribution:
        '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      url: MAPBOX_TILE_STYLE_URL,
      tileSize: 512,
      zoomOffset: -1,
    });
  }

  return providers;
}

export function hasMapboxTileProvider() {
  return MAPBOX_TOKEN.startsWith("pk.");
}

export function logMapEvent(
  scope: string,
  message: string,
  details?: Record<string, unknown>,
  level: "debug" | "warn" | "error" = "debug",
) {
  const payload = details ? { scope, ...details } : { scope };

  if (level === "error") {
    console.error(`[map] ${message}`, payload);
    return;
  }

  if (level === "warn") {
    console.warn(`[map] ${message}`, payload);
    return;
  }

  if (isDevelopmentEnvironment()) {
    console.debug(`[map] ${message}`, payload);
  }
}

export async function getGeolocationPermissionState(): Promise<MapPermissionState> {
  if (typeof navigator === "undefined") {
    return "unknown";
  }

  if (!("geolocation" in navigator)) {
    return "unavailable";
  }

  if (!("permissions" in navigator) || typeof navigator.permissions?.query !== "function") {
    return "unknown";
  }

  try {
    const status = await navigator.permissions.query({
      name: "geolocation" as PermissionName,
    });

    if (
      status.state === "granted" ||
      status.state === "denied" ||
      status.state === "prompt"
    ) {
      return status.state;
    }

    return "unknown";
  } catch {
    return "unknown";
  }
}

export async function requestCurrentBrowserLocation(
  options?: PositionOptions,
): Promise<BrowserLocationResult> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return {
      coordinates: null,
      permission: "unavailable",
      error: "Current location is not supported on this device.",
    };
  }

  const permission = await getGeolocationPermissionState();

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates = normalizeCoordinates({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });

        resolve({
          coordinates,
          permission: permission === "unknown" ? "granted" : permission,
          error: coordinates ? null : "The device returned invalid coordinates.",
        });
      },
      (error) => {
        const nextPermission =
          permission === "unknown" && error.code === error.PERMISSION_DENIED
            ? "denied"
            : permission;

        let message = "We couldn’t detect your current location.";

        if (error.code === error.PERMISSION_DENIED) {
          message = "Location permission is denied.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          message = "Current location is unavailable.";
        } else if (error.code === error.TIMEOUT) {
          message = "Current location request timed out.";
        }

        resolve({
          coordinates: null,
          permission: nextPermission,
          error: message,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 120000,
        ...options,
      },
    );
  });
}
