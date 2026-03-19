"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getApiBase } from "../lib/apiBase";

export type Store = {
  id: number;
  store_name: string;
  category: string;
  address: string | null;
  latitude: string | number;
  longitude: string | number;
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
  activeStoreId?: number | string | null;
};

const userIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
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

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo([lat, lng], 14, { duration: 0.8 });
  }, [lat, lng, map]);

  return null;
}

export default function HomeMap({
  onStoreSelect,
  searchQuery,
  onlySearchResults = false,
  userLocation,
  focusStoreId = null,
  activeStoreId = null,
}: HomeMapProps) {
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [error, setError] = useState("");
  const onStoreSelectRef = useRef(onStoreSelect);
  const positionRef = useRef<[number, number] | null>(null);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);
  useEffect(() => {
    onStoreSelectRef.current = onStoreSelect;
  }, [onStoreSelect]);

  useEffect(() => {
    if (userLocation) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPosition([userLocation.lat, userLocation.lng]);
      return;
    }

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      setPosition([6.5244, 3.3792]);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition([pos.coords.latitude, pos.coords.longitude]);
      },
      () => {
        setError("Location access denied or unavailable.");
        setPosition([6.5244, 3.3792]);
      },
    );
  }, [userLocation]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const FETCH_TIMEOUT_MS = 12000;

    const fetchStores = async () => {
      try {
        setError("");
        const apiBase = getApiBase();

        const cleanedQuery = searchQuery?.trim();
        let url = `${apiBase}/stores`;
        const activeCoords =
          userLocation ||
          (positionRef.current
            ? { lat: positionRef.current[0], lng: positionRef.current[1] }
            : null);

        if (onlySearchResults) {
          if (!cleanedQuery) {
            console.debug("HomeMap fetch skipped (no search query)");
            setStores([]);
            setError("");
            return;
          }

          const params = new URLSearchParams();
          params.set("query", cleanedQuery);
          params.set("product", cleanedQuery); // support backends expecting either key
          if (activeCoords) {
            params.set("lat", String(activeCoords.lat));
            params.set("lng", String(activeCoords.lng));
          }
          url = `${apiBase}/search?${params.toString()}`;
        }

        console.debug("HomeMap fetch start", {
          url,
          timeoutMs: FETCH_TIMEOUT_MS,
          onlySearchResults,
        });
        const timeoutId = setTimeout(() => controller.abort("timeout"), FETCH_TIMEOUT_MS);

        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const text = await response.text();
          console.debug("HomeMap stores non-OK", { status: response.status, url, text });
          return;
        }

        const data = await response.json();

        const rawStores =
          onlySearchResults && cleanedQuery
            ? data.results || data.stores || []
            : data.stores || [];

        const pickId = (...values: unknown[]) => {
          for (const value of values) {
            if (typeof value === "string" || typeof value === "number") {
              return value;
            }
          }
          return undefined;
        };

        const normalized: Store[] = (rawStores as unknown[])
          .map((item) => {
            if (!item || typeof item !== "object") return null;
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
            if (storeId == null) return null;
            const getText = (value: unknown, fallback = "") =>
              typeof value === "string" && value.trim().length
                ? value
                : fallback;
            return {
              id: storeId as number,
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
              latitude: (obj.latitude as string | number | undefined) ?? obj.lat,
              longitude:
                (obj.longitude as string | number | undefined) ?? obj.lng,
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
            };
          })
          .filter((x: Store | null): x is Store => Boolean(x));

        const deduped = normalized.filter((item, index, arr) => {
          return (
            item.id != null &&
            index === arr.findIndex((x) => String(x.id) === String(item.id))
          );
        });

        if (cancelled) return;
        setStores(deduped);

        const focusId = activeStoreId || focusStoreId;
        if (focusId) {
          const focus = deduped.find(
            (store) => String(store.id) === String(focusId),
          );
          if (focus) {
            const latNum = Number(focus.latitude);
            const lngNum = Number(focus.longitude);
            if (!Number.isNaN(latNum) && !Number.isNaN(lngNum)) {
              setPosition([latNum, lngNum]);
              onStoreSelectRef.current?.(focus);
            }
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") {
          console.debug("HomeMap fetch aborted/timeout", { reason: err.message });
          return;
        }
        console.debug("HomeMap fetch failed (non-fatal)", err);
      }
    };

    fetchStores();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [searchQuery, onlySearchResults, focusStoreId, activeStoreId, userLocation]);

  useEffect(() => {
    const focusId = activeStoreId || focusStoreId;
    if (!focusId) return;
    const focus = stores.find((store) => String(store.id) === String(focusId));
    if (!focus) return;
    const latNum = Number(focus.latitude);
    const lngNum = Number(focus.longitude);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPosition([latNum, lngNum]);
  }, [activeStoreId, focusStoreId, stores]);

  const validStores = useMemo(() => {
    return stores.filter((store) => {
      const lat = Number(store.latitude);
      const lng = Number(store.longitude);
      return !Number.isNaN(lat) && !Number.isNaN(lng);
    });
  }, [stores]);

  return (
    <div
      style={{
        width: "100vw",
        height: "100dvh",
      }}
    >
      {!position ? (
        <div
          style={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#f3f4f6",
          }}
        >
          {error || "Getting your location..."}
        </div>
      ) : (
        <MapContainer
          center={position}
          zoom={14}
          zoomControl={false}
          style={{ width: "100%", height: "100%" }}
        >
          <TileLayer
            attribution={
              process.env.NEXT_PUBLIC_MAPBOX_TOKEN
                ? '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            }
            url={
              process.env.NEXT_PUBLIC_MAPBOX_TOKEN
                ? `https://api.mapbox.com/styles/v1/mapbox/navigation-day-v1/tiles/{z}/{x}/{y}?access_token=${process.env.NEXT_PUBLIC_MAPBOX_TOKEN}`
                : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            }
            tileSize={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ? 512 : 256}
            zoomOffset={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ? -1 : 0}
          />

          <RecenterMap lat={position[0]} lng={position[1]} />

          {/* USER = BLUE */}
          <Marker position={position} icon={userIcon}>
            <Popup>You are here</Popup>
          </Marker>

          {/* STORES = RED PINS */}
          {validStores.map((store, index) => {
            const lat = Number(store.latitude);
            const lng = Number(store.longitude);
            const isActive =
              activeStoreId !== null &&
              String(store.id) === String(activeStoreId);
            const activePinIcon = new L.DivIcon({
              html: `
                <div style="
                  width: 22px;
                  height: 22px;
                  background: #38bdf8;
                  border: 3px solid white;
                  border-radius: 9999px 9999px 9999px 0;
                  transform: rotate(-45deg);
                  box-shadow: 0 6px 14px rgba(0,0,0,0.3);
                "></div>
              `,
              className: "",
              iconSize: [22, 22],
              iconAnchor: [11, 22],
            });

            return (
              <Marker
                key={store.id ?? `store-${lat}-${lng}-${index}`}
                position={[lat, lng]}
                icon={isActive ? activePinIcon : storePinIcon}
                eventHandlers={{
                  click: () => {
                    onStoreSelectRef.current?.(store);
                  },
                }}
              >
                <Popup>
                  <div>
                    <strong>{store.store_name}</strong>
                    <br />
                    {store.address || "Nearby store"}
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      )}
    </div>
  );
}
