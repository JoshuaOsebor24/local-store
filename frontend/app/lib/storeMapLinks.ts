"use client";

import { normalizeCoordinatesFromLatLng } from "./mapRuntime";

export function parseCoordinate(value: string | number | null | undefined) {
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

export function toFocusCoordinates(
  latitude: string | number | null | undefined,
  longitude: string | number | null | undefined,
) {
  return normalizeCoordinatesFromLatLng(latitude, longitude);
}

export function buildGoogleMapsDirectionsUrl(location: {
  latitude?: string | number | null;
  longitude?: string | number | null;
}) {
  const coordinates = toFocusCoordinates(location.latitude, location.longitude);

  if (!coordinates) {
    return null;
  }

  const params = new URLSearchParams({
    api: "1",
    destination: `${coordinates.lat},${coordinates.lng}`,
  });

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildStorePreviewHref(location: {
  storeId: number | string;
  latitude?: string | number | null;
  longitude?: string | number | null;
}) {
  const params = new URLSearchParams({
    focusStore: String(location.storeId),
    preview: "true",
  });
  const coordinates = toFocusCoordinates(location.latitude, location.longitude);

  if (coordinates) {
    params.set("lat", String(coordinates.lat));
    params.set("lng", String(coordinates.lng));
  }

  return `/?${params.toString()}`;
}
