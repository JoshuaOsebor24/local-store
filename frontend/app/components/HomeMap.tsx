"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Marker, Popup, useMap } from "react-leaflet";
import L, { type Marker as LeafletMarker } from "leaflet";
import LeafletMapSurface, { MapInlineStatus } from "./map/LeafletMapSurface";
import { getApiBaseCandidates } from "../lib/apiBase";
import {
  DEFAULT_MAP_COORDINATES,
  DEFAULT_MAP_ZOOM,
  formatCoordinates,
  getGeolocationPermissionState,
  logMapEvent,
  normalizeCoordinates,
  normalizeCoordinatesFromLatLng,
  readStoredBrowserLocation,
  requestCurrentBrowserLocation,
  toLeafletLatLng,
  type Coordinates,
  type MapPermissionState,
  writeStoredBrowserLocation,
} from "../lib/mapRuntime";

export type Store = {
  id: number | string;
  store_name: string;
  category: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone_number: string | null;
  verified: boolean;
  subscription_tier: number;
  image_url: string | null;
};

type HomeMapProps = {
  onStoreSelect?: (store: Store) => void;
  searchQuery?: string;
  onlySearchResults?: boolean;
  userLocation?: { lat: number; lng: number } | null;
  focusStoreId?: number | string | null;
  suppressedStoreId?: number | string | null;
  activeStoreId?: number | string | null;
  focusCoordinates?: { lat: number; lng: number } | null;
  previewMode?: boolean;
};

const userPinIcon = new L.DivIcon({
  className: "neara-user-pin-wrapper",
  html: `
    <div style="
      position: relative;
      width: 22px;
      height: 22px;
      border-radius: 9999px;
      background: #2563eb;
      border: 3px solid rgba(255,255,255,0.98);
      box-shadow:
        0 0 0 8px rgba(37, 99, 235, 0.18),
        0 10px 26px rgba(15, 23, 42, 0.32);
    "></div>
  `,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const storePinIcon = new L.DivIcon({
  html: `
    <div style="
      width: 18px;
      height: 18px;
      background: #ef4444;
      border: 3px solid white;
      border-radius: 9999px 9999px 9999px 0;
      transform: rotate(-45deg);
      box-shadow: 0 4px 12px rgba(0,0,0,0.28);
    "></div>
  `,
  className: "",
  iconSize: [18, 18],
  iconAnchor: [9, 18],
});

const activeStorePinIcon = new L.DivIcon({
  html: `
    <div class="neara-selected-pin">
      <span class="neara-selected-pin__pulse"></span>
      <span class="neara-selected-pin__marker"></span>
    </div>
  `,
  className: "neara-selected-pin-wrapper",
  iconSize: [34, 34],
  iconAnchor: [17, 30],
});

function normalizeSearchQuery(value: string | undefined) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function RecenterMap({
  center,
  previewMode = false,
}: {
  center: Coordinates;
  previewMode?: boolean;
}) {
  const map = useMap();
  const previousCenterKeyRef = useRef("");
  const hasAppliedPreviewOffsetRef = useRef(false);

  useEffect(() => {
    const nextCenterKey = `${center.lat}:${center.lng}:${previewMode ? "preview" : "standard"}`;

    if (previousCenterKeyRef.current === nextCenterKey) {
      return;
    }

    previousCenterKeyRef.current = nextCenterKey;

    const zoom = DEFAULT_MAP_ZOOM;
    let nextCenter = toLeafletLatLng(center);

    if (previewMode) {
      const targetPoint = map.project(L.latLng(center.lat, center.lng), zoom);
      const previewOffsetY = -Math.round(
        Math.min(Math.max(map.getSize().y * 0.22, 150), 210),
      );
      const adjustedPoint = L.point(targetPoint.x, targetPoint.y - previewOffsetY);
      const adjustedLatLng = map.unproject(adjustedPoint, zoom);

      nextCenter = [adjustedLatLng.lat, adjustedLatLng.lng];
    }

    if (previewMode && !hasAppliedPreviewOffsetRef.current) {
      hasAppliedPreviewOffsetRef.current = true;
      map.setView(nextCenter, zoom, { animate: false });
      return;
    }

    map.flyTo(nextCenter, zoom, { duration: 0.8 });
  }, [center, map, previewMode]);

  return null;
}

function CenterOnUserLocationOnce({
  userLocation,
  enabled,
}: {
  userLocation: Coordinates | null;
  enabled: boolean;
}) {
  const map = useMap();
  const hasCenteredRef = useRef(false);

  useEffect(() => {
    if (!enabled || !userLocation || hasCenteredRef.current) {
      return;
    }

    hasCenteredRef.current = true;
    console.log("Centering map on user location", {
      lat: userLocation.lat,
      lng: userLocation.lng,
      zoom: 14,
    });
    map.flyTo([userLocation.lat, userLocation.lng], 14, {
      duration: 0.8,
    });
  }, [enabled, map, userLocation]);

  return null;
}

export default function HomeMap({
  onStoreSelect,
  searchQuery,
  onlySearchResults = false,
  userLocation,
  focusStoreId = null,
  suppressedStoreId = null,
  activeStoreId = null,
  focusCoordinates = null,
  previewMode = false,
}: HomeMapProps) {
  const apiBases = useMemo(() => getApiBaseCandidates(), []);
  const normalizedPropUserLocation = useMemo(
    () => normalizeCoordinates(userLocation),
    [userLocation],
  );
  const initialStoredBrowserLocation = useMemo(() => {
    return normalizedPropUserLocation ?? readStoredBrowserLocation();
  }, [normalizedPropUserLocation]);
  const [detectedUserLocation, setDetectedUserLocation] = useState<Coordinates | null>(
    initialStoredBrowserLocation,
  );
  const [permissionState, setPermissionState] =
    useState<MapPermissionState>("unknown");
  const [locationState, setLocationState] = useState<
    "idle" | "loading" | "ready" | "fallback"
  >(initialStoredBrowserLocation ? "ready" : "idle");
  const [locationMessage, setLocationMessage] = useState(
    normalizedPropUserLocation || !initialStoredBrowserLocation
      ? ""
      : "Centered on your last known location while we refresh your live position.",
  );
  const [stores, setStores] = useState<Store[]>([]);
  const onStoreSelectRef = useRef(onStoreSelect);
  const markerRefs = useRef<Record<string, LeafletMarker | null>>({});
  const locationRequestIdRef = useRef(0);

  useEffect(() => {
    onStoreSelectRef.current = onStoreSelect;
  }, [onStoreSelect]);

  useEffect(() => {
    if (!normalizedPropUserLocation) {
      return;
    }

    writeStoredBrowserLocation(normalizedPropUserLocation);
    logMapEvent("home-map", "Stored provided user location", {
      coordinates: normalizedPropUserLocation,
    });
  }, [normalizedPropUserLocation]);

  useEffect(() => {
    if (!initialStoredBrowserLocation || normalizedPropUserLocation) {
      return;
    }

    logMapEvent("home-map", "Restored last known browser location", {
      coordinates: initialStoredBrowserLocation,
    });
  }, [initialStoredBrowserLocation, normalizedPropUserLocation]);

  const requestDeviceLocation = useCallback(
    async (reason: "mount" | "retry") => {
      const requestId = locationRequestIdRef.current + 1;
      locationRequestIdRef.current = requestId;

      const currentPermission = await getGeolocationPermissionState();

      if (requestId !== locationRequestIdRef.current) {
        return;
      }

      setPermissionState(currentPermission);
      setLocationState("loading");
      setLocationMessage("Finding your current location.");
      logMapEvent("home-map", "Location request started", {
        reason,
        permission: currentPermission,
      });

      const result = await requestCurrentBrowserLocation();

      if (requestId !== locationRequestIdRef.current) {
        return;
      }

      setPermissionState(result.permission);
      console.log("Location permission result", {
        reason,
        permission: result.permission,
        hasCoordinates: Boolean(result.coordinates),
        error: result.error,
      });

      if (result.coordinates) {
        writeStoredBrowserLocation(result.coordinates);
        setDetectedUserLocation(result.coordinates);
        setLocationState("ready");
        setLocationMessage("");
        logMapEvent("home-map", "Location request succeeded", {
          coordinates: result.coordinates,
          permission: result.permission,
          reason,
        });
        return;
      }

      const storedBrowserLocation = readStoredBrowserLocation();

      if (storedBrowserLocation) {
        setDetectedUserLocation(storedBrowserLocation);
        setLocationState("ready");
        setLocationMessage(
          result.permission === "denied"
            ? "Location access is denied, so the map is centered on your last known location."
            : "Using your last known location while live location is unavailable.",
        );
        logMapEvent(
          "home-map",
          "Using stored browser location after live location failed",
          {
            permission: result.permission,
            reason,
            error: result.error,
            storedCoordinates: storedBrowserLocation,
          },
          "warn",
        );
        return;
      }

      setDetectedUserLocation(null);
      setLocationState("fallback");
      setLocationMessage(result.error || "Using the default region.");
      logMapEvent(
        "home-map",
        "Location request failed; falling back to default region",
        {
          permission: result.permission,
          reason,
          error: result.error,
          fallbackCoordinates: DEFAULT_MAP_COORDINATES,
        },
        "warn",
      );
    },
    [],
  );

  useEffect(() => {
    if (normalizedPropUserLocation) {
      logMapEvent("home-map", "Using provided user location", {
        coordinates: normalizedPropUserLocation,
      });
      return;
    }

    if (previewMode) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void requestDeviceLocation("mount");
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [normalizedPropUserLocation, previewMode, requestDeviceLocation]);

  const effectiveUserLocation = normalizedPropUserLocation ?? detectedUserLocation;
  const effectivePermissionState = normalizedPropUserLocation
    ? "granted"
    : permissionState;
  const effectiveLocationState = normalizedPropUserLocation ? "ready" : locationState;
  const effectiveLocationMessage = normalizedPropUserLocation ? "" : locationMessage;

  const focusCenter = useMemo(
    () => normalizeCoordinates(focusCoordinates),
    [focusCoordinates],
  );

  const validStores = useMemo(() => {
    return stores.filter((store) =>
      Boolean(normalizeCoordinatesFromLatLng(store.latitude, store.longitude)),
    );
  }, [stores]);

  const activeFocusCenter = useMemo(() => {
    const focusId = activeStoreId || focusStoreId;

    if (!focusId) {
      return null;
    }

    const focus = validStores.find((store) => String(store.id) === String(focusId));

    if (!focus) {
      return null;
    }

    return normalizeCoordinatesFromLatLng(focus.latitude, focus.longitude);
  }, [activeStoreId, focusStoreId, validStores]);

  const resolvedCenter =
    activeFocusCenter ?? focusCenter ?? effectiveUserLocation ?? DEFAULT_MAP_COORDINATES;
  const shouldCenterOnUserLocation =
    !previewMode && !focusCenter && !activeFocusCenter;

  useEffect(() => {
    const focusId = activeStoreId || focusStoreId;

    if (!focusId) {
      return;
    }

    if (suppressedStoreId && String(focusId) === String(suppressedStoreId)) {
      return;
    }

    const focus = validStores.find((store) => String(store.id) === String(focusId));

    if (!focus) {
      return;
    }

    onStoreSelectRef.current?.(focus);
    markerRefs.current[String(focus.id)]?.openPopup();
  }, [activeStoreId, focusStoreId, suppressedStoreId, validStores]);

  useEffect(() => {
    const controller = new AbortController();
    let isCancelled = false;
    const fetchTimeoutId = window.setTimeout(() => controller.abort("timeout"), 12000);

    const fetchStores = async () => {
      const cleanedQuery = normalizeSearchQuery(searchQuery);

      if (onlySearchResults && !cleanedQuery) {
        setStores([]);
        logMapEvent("home-map", "Store fetch skipped because search query is empty");
        return;
      }

      if (onlySearchResults && cleanedQuery.length < 2) {
        setStores([]);
        logMapEvent("home-map", "Store fetch skipped because search query is too short", {
          query: cleanedQuery,
        });
        return;
      }

      const activeCoords = effectiveUserLocation;
      let rawStores: unknown[] = [];
      let fetched = false;
      let lastError = "Could not load map data";

      for (const apiBase of apiBases) {
        const params = new URLSearchParams();
        let url = `${apiBase}/stores`;

        if (onlySearchResults && cleanedQuery) {
          params.set("query", cleanedQuery);

          if (activeCoords) {
            params.set("lat", String(activeCoords.lat));
            params.set("lng", String(activeCoords.lng));
          }

          url = `${apiBase}/search?${params.toString()}`;
        }

        logMapEvent("home-map", "Store fetch started", {
          onlySearchResults,
          query: cleanedQuery,
          url,
          userCoordinates: activeCoords,
        });

        try {
          const response = await fetch(url, {
            signal: controller.signal,
            cache: "no-store",
          });

          if (!response.ok) {
            lastError = `Could not load map data (${response.status})`;
            logMapEvent(
              "home-map",
              "Store fetch received non-OK response",
              {
                status: response.status,
                url,
              },
              "warn",
            );
            continue;
          }

          const data = await response.json();
          rawStores =
            onlySearchResults && cleanedQuery
              ? data.results || data.stores || []
              : data.stores || [];
          fetched = true;
          break;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            throw error;
          }

          lastError = error instanceof Error ? error.message : "Could not load map data";
        }
      }

      if (!fetched) {
        throw new Error(lastError);
      }

      const pickId = (...values: unknown[]) => {
        for (const value of values) {
          if (typeof value === "string" || typeof value === "number") {
            return value;
          }
        }

        return undefined;
      };

      const normalized = (rawStores as unknown[])
        .map((item) => {
          if (!item || typeof item !== "object") {
            return null;
          }

          const obj = item as Record<string, unknown>;
          const storeId = pickId(
            obj.store_id,
            obj.storeId,
            obj.storeid,
            typeof obj.store === "object" && obj.store !== null
              ? (obj.store as Record<string, unknown>).id
              : undefined,
            obj.id,
          );

          if (storeId == null) {
            return null;
          }

          const getText = (value: unknown, fallback = "") =>
            typeof value === "string" && value.trim().length ? value : fallback;

          const coordinates = normalizeCoordinatesFromLatLng(
            (obj.latitude as string | number | undefined) ?? (obj.lat as string | number),
            (obj.longitude as string | number | undefined) ?? (obj.lng as string | number),
          );

          return {
            id: storeId,
            store_name:
              getText(obj.store_name) ||
              getText(obj.store) ||
              getText(obj.name) ||
              "Store",
            category:
              getText(obj.category) ||
              getText(obj.store_category) ||
              "Store",
            address: getText(obj.address) || getText(obj.store_address) || null,
            latitude: coordinates?.lat ?? null,
            longitude: coordinates?.lng ?? null,
            phone_number:
              (obj.phone_number as string | undefined) ||
              (obj.store_phone as string | undefined) ||
              null,
            verified: Boolean(obj.verified),
            subscription_tier:
              (typeof obj.subscription_tier === "number"
                ? obj.subscription_tier
                : 0) || 0,
            image_url:
              (obj.image_url as string | undefined) ||
              (obj.store_image as string | undefined) ||
              null,
          } satisfies Store;
        })
        .filter((store): store is Store => Boolean(store));

      const deduped = normalized.filter((item, index, allStores) => {
        return index === allStores.findIndex((store) => String(store.id) === String(item.id));
      });

      if (isCancelled) {
        return;
      }

      const invalidCoordinateCount = deduped.length - deduped.filter((store) => store.latitude !== null && store.longitude !== null).length;

      logMapEvent("home-map", "Store fetch completed", {
        totalStores: deduped.length,
        invalidCoordinateCount,
      });
      console.log("Store pins fetched", {
        totalStores: deduped.length,
        invalidCoordinateCount,
      });

      setStores(deduped);
    };

    void fetchStores()
      .catch((error) => {
        if (isCancelled) {
          return;
        }

        if (error instanceof DOMException && error.name === "AbortError") {
          logMapEvent("home-map", "Store fetch aborted", {
            reason: error.message,
          });
          return;
        }

        logMapEvent(
          "home-map",
          "Store fetch failed",
          {
            errorMessage: error instanceof Error ? error.message : String(error),
          },
          "warn",
        );
        setStores([]);
      })
      .finally(() => {
        window.clearTimeout(fetchTimeoutId);
      });

    return () => {
      isCancelled = true;
      window.clearTimeout(fetchTimeoutId);
      controller.abort();
    };
  }, [apiBases, effectiveUserLocation, onlySearchResults, searchQuery]);

  const overlayContent = useMemo(() => {
    const items: ReactNode[] = [];
    const isUsingFallbackCenter =
      !activeFocusCenter && !focusCenter && !effectiveUserLocation;

    if (effectiveLocationState === "loading" && !focusCenter && !activeFocusCenter) {
      items.push(
        <MapInlineStatus
          key="locating"
          title="Finding your location"
          description="The map is already loaded. We’re updating the center as soon as your device returns a position."
        />,
      );
    }

    if (effectiveLocationState === "fallback") {
      items.push(
        <MapInlineStatus
          key="fallback"
          tone={effectivePermissionState === "denied" ? "warning" : "info"}
          title={
            effectivePermissionState === "denied"
              ? "Location permission denied"
              : "Using default region"
          }
          description={
            effectivePermissionState === "denied"
              ? "The map still works with the default region. Allow location access if you want automatic centering."
              : effectiveLocationMessage ||
                "Live location is unavailable, so the map is using the default region."
          }
          actionLabel="Retry location"
          onAction={() => {
            void requestDeviceLocation("retry");
          }}
        />,
      );
    } else if (
      effectiveLocationState === "ready" &&
      effectiveLocationMessage &&
      !focusCenter &&
      !activeFocusCenter
    ) {
      items.push(
        <MapInlineStatus
          key="stored-location"
          title="Centered on your location"
          description={effectiveLocationMessage}
          actionLabel="Refresh location"
          onAction={() => {
            void requestDeviceLocation("retry");
          }}
        />,
      );
    } else if (
      effectivePermissionState === "denied" &&
      isUsingFallbackCenter &&
      effectiveLocationState !== "loading"
    ) {
      items.push(
        <MapInlineStatus
          key="permission-denied"
          tone="warning"
          title="Location access is blocked"
          description="Stores still load on the map with the default region. Retry after enabling browser location access."
          actionLabel="Retry location"
          onAction={() => {
            void requestDeviceLocation("retry");
          }}
        />,
      );
    }

    return items;
  }, [
    activeFocusCenter,
    effectiveLocationMessage,
    effectiveLocationState,
    effectivePermissionState,
    effectiveUserLocation,
    focusCenter,
    requestDeviceLocation,
  ]);

  useEffect(() => {
    logMapEvent("home-map", "Resolved map center updated", {
      resolvedCenter,
      activeFocusCenter,
      focusCenter,
      detectedUserLocation: effectiveUserLocation,
      permissionState: effectivePermissionState,
      locationState: effectiveLocationState,
    });
  }, [
    activeFocusCenter,
    effectiveLocationState,
    effectivePermissionState,
    effectiveUserLocation,
    focusCenter,
    resolvedCenter,
  ]);

  return (
    <div className="neara-home-map h-full w-full">
      <LeafletMapSurface
        mapId={previewMode ? "home-map-preview" : "home-map"}
        center={resolvedCenter}
        zoom={DEFAULT_MAP_ZOOM}
        zoomControl={false}
        className="h-full w-full"
        mapClassName="h-full w-full"
        mapStyle={{ width: "100%", height: "100%" }}
        overlayContent={overlayContent}
      >
        <RecenterMap center={resolvedCenter} previewMode={previewMode} />
        <CenterOnUserLocationOnce
          userLocation={effectiveUserLocation}
          enabled={shouldCenterOnUserLocation}
        />

        {effectiveUserLocation ? (
          <Marker position={toLeafletLatLng(effectiveUserLocation)} icon={userPinIcon}>
            <Popup>You are here</Popup>
          </Marker>
        ) : null}

        {validStores.map((store, index) => {
          const coordinates = normalizeCoordinatesFromLatLng(
            store.latitude,
            store.longitude,
          );

          if (!coordinates) {
            return null;
          }

          const isActive =
            activeStoreId !== null && String(store.id) === String(activeStoreId);

          return (
            <Marker
              key={store.id ?? `store-${coordinates.lat}-${coordinates.lng}-${index}`}
              position={toLeafletLatLng(coordinates)}
              icon={isActive ? activeStorePinIcon : storePinIcon}
              ref={(marker) => {
                markerRefs.current[String(store.id)] = marker;
              }}
              eventHandlers={{
                click: () => {
                  logMapEvent("home-map", "Store marker selected", {
                    storeId: store.id,
                    coordinates,
                    storeName: store.store_name,
                  });
                  onStoreSelectRef.current?.(store);
                },
              }}
            >
              <Popup
                className="neara-store-popup"
                closeButton={false}
                autoClose={false}
                closeOnClick={false}
              >
                <div>
                  <strong>{store.store_name}</strong>
                  <br />
                  {store.address || "Nearby store"}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </LeafletMapSurface>

      <div className="sr-only" aria-live="polite">
        Home map center {formatCoordinates(resolvedCenter)} with {validStores.length} visible
        stores.
      </div>
    </div>
  );
}
