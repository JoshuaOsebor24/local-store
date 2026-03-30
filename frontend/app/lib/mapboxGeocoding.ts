"use client";

import { normalizeCoordinates } from "./mapRuntime";

export type Coordinates = {
  lat: number;
  lng: number;
};

export type MapboxAddressSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  label: string;
  placeName: string;
  coordinates: Coordinates | null;
};

type MapboxFeature = {
  id?: string;
  place_name?: string;
  center?: [number, number];
  geometry?: {
    coordinates?: [number, number];
  };
};

type MapboxGeocodingResponse = {
  features?: MapboxFeature[];
  message?: string;
};

export class MapboxRequestError extends Error {
  status: number;
  statusText: string;
  url: string;
  body: unknown;

  constructor(
    message: string,
    details: {
      status: number;
      statusText: string;
      url: string;
      body: unknown;
    },
  ) {
    super(message);
    this.name = "MapboxRequestError";
    this.status = details.status;
    this.statusText = details.statusText;
    this.url = details.url;
    this.body = details.body;
  }
}

function getCoordinatesFromFeature(feature: MapboxFeature) {
  const [lng, lat] = feature.center || feature.geometry?.coordinates || [];
  return normalizeCoordinates({ lat, lng });
}

function getMapboxErrorMessage(body: unknown, statusText: string, fallbackMessage: string) {
  if (body && typeof body === "object") {
    if ("message" in body && typeof body.message === "string" && body.message.trim()) {
      return body.message;
    }

    if ("error" in body && typeof body.error === "string" && body.error.trim()) {
      return body.error;
    }
  }

  if (typeof body === "string" && body.trim()) {
    return body;
  }

  return statusText || fallbackMessage;
}

async function parseMapboxResponseBody(response: Response) {
  const rawBody = await response.text();

  if (!rawBody.trim()) {
    return null;
  }

  try {
    return JSON.parse(rawBody) as MapboxGeocodingResponse;
  } catch {
    return rawBody;
  }
}

async function fetchMapboxGeocoding(url: string, fallbackMessage: string) {
  const response = await fetch(url, {
    cache: "no-store",
  });
  const body = await parseMapboxResponseBody(response);

  if (!response.ok) {
    throw new MapboxRequestError(
      getMapboxErrorMessage(body, response.statusText, fallbackMessage),
      {
        status: response.status,
        statusText: response.statusText,
        url,
        body,
      },
    );
  }

  if (!body || typeof body !== "object") {
    throw new Error("Mapbox returned an unreadable response.");
  }

  return body as MapboxGeocodingResponse;
}

function toMapboxSuggestion(feature: MapboxFeature) {
  const placeName = feature.place_name?.trim();

  if (!placeName) {
    return null;
  }

  const [title, ...rest] = placeName.split(",").map((part) => part.trim());
  const subtitle = rest.join(", ");

  return {
    id: feature.id || placeName,
    title: title || placeName,
    subtitle,
    label: placeName,
    placeName,
    coordinates: getCoordinatesFromFeature(feature),
  } satisfies MapboxAddressSuggestion;
}

function buildMapboxAutocompleteUrl({
  query,
  accessToken,
  proximity,
}: {
  query: string;
  accessToken: string;
  proximity?: Coordinates | null;
}) {
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${accessToken}&autocomplete=true&limit=5&country=ng`;

  if (!proximity) {
    return url;
  }

  return `${url}&proximity=${proximity.lng},${proximity.lat}`;
}

function buildMapboxGeocodingUrl({
  query,
  accessToken,
  proximity,
}: {
  query: string;
  accessToken: string;
  proximity?: Coordinates | null;
}) {
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${accessToken}&autocomplete=false&limit=1&country=ng`;

  if (!proximity) {
    return url;
  }

  return `${url}&proximity=${proximity.lng},${proximity.lat}`;
}

function buildMapboxReverseGeocodingUrl({
  coordinates,
  accessToken,
}: {
  coordinates: Coordinates;
  accessToken: string;
}) {
  return `https://api.mapbox.com/geocoding/v5/mapbox.places/${coordinates.lng},${coordinates.lat}.json?access_token=${accessToken}&limit=1&country=ng`;
}

export function getMapboxAutocompleteUrl({
  query,
  accessToken,
  proximity,
}: {
  query: string;
  accessToken: string;
  proximity?: Coordinates | null;
}) {
  return buildMapboxAutocompleteUrl({
    query,
    accessToken,
    proximity,
  });
}

export function getMapboxRequestDetails(error: unknown) {
  if (error instanceof MapboxRequestError) {
    return {
      status: error.status,
      statusText: error.statusText,
      body: error.body,
      url: error.url,
    };
  }

  return null;
}

export async function fetchMapboxPlaceSuggestions({
  accessToken,
  query,
  proximity,
}: {
  accessToken: string;
  query: string;
  proximity?: Coordinates | null;
}) {
  const url = buildMapboxAutocompleteUrl({
    query,
    accessToken,
    proximity,
  });
  const response = await fetchMapboxGeocoding(url, "Mapbox autocomplete request failed.");

  return (response.features || [])
    .map(toMapboxSuggestion)
    .filter((feature): feature is MapboxAddressSuggestion => Boolean(feature))
    .slice(0, 5);
}

export async function geocodeMapboxAddress({
  accessToken,
  query,
  proximity,
}: {
  accessToken: string;
  query: string;
  proximity?: Coordinates | null;
}) {
  const url = buildMapboxGeocodingUrl({
    query,
    accessToken,
    proximity,
  });
  const response = await fetchMapboxGeocoding(url, "Mapbox geocoding request failed.");
  const match = response.features?.[0];
  const coordinates = match ? getCoordinatesFromFeature(match) : null;

  if (!match?.place_name || !coordinates) {
    return null;
  }

  return {
    formattedAddress: match.place_name,
    coordinates,
    resultCount: response.features?.length || 0,
    url,
  };
}

export async function reverseGeocodeMapboxCoordinates({
  accessToken,
  coordinates,
}: {
  accessToken: string;
  coordinates: Coordinates;
}) {
  const url = buildMapboxReverseGeocodingUrl({
    coordinates,
    accessToken,
  });
  const response = await fetchMapboxGeocoding(url, "Mapbox reverse geocoding request failed.");

  return {
    formattedAddress: response.features?.[0]?.place_name || "",
    url,
  };
}
