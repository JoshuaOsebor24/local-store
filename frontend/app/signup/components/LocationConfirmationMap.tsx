"use client";

import { useEffect, useMemo, useRef } from "react";
import { Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L, { type Marker as LeafletMarker } from "leaflet";
import LeafletMapSurface, { MapInlineStatus } from "../../components/map/LeafletMapSurface";
import {
  DEFAULT_MAP_COORDINATES,
  DEFAULT_PICKER_ZOOM,
  formatCoordinates,
  logMapEvent,
  normalizeCoordinates,
  toLeafletLatLng,
  type Coordinates,
} from "../../lib/mapRuntime";

type LocationConfirmationMapProps = {
  coordinates: Coordinates | null;
  storeName: string;
  address: string;
  onChange: (coordinates: Coordinates) => void;
};

const selectedPinIcon = new L.DivIcon({
  className: "neara-selected-pin-wrapper",
  html: `
    <div class="neara-selected-pin">
      <div class="neara-selected-pin__pulse"></div>
      <div class="neara-selected-pin__marker"></div>
    </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

function Recenter({
  coordinates,
  fallbackCenter,
}: {
  coordinates: Coordinates | null;
  fallbackCenter: Coordinates;
}) {
  const map = useMap();
  const previousKeyRef = useRef("");

  useEffect(() => {
    const targetCoordinates = coordinates ?? fallbackCenter;
    const nextKey = `${targetCoordinates.lat}:${targetCoordinates.lng}:${coordinates ? "selected" : "fallback"}`;

    if (previousKeyRef.current === nextKey) {
      return;
    }

    previousKeyRef.current = nextKey;
    map.flyTo(toLeafletLatLng(targetCoordinates), coordinates ? DEFAULT_PICKER_ZOOM : 13, {
      duration: 0.6,
    });
  }, [coordinates, fallbackCenter, map]);

  return null;
}

function MapClickHandler({
  onChange,
}: {
  onChange: (coordinates: Coordinates) => void;
}) {
  useMapEvents({
    click(event) {
      const nextCoordinates = normalizeCoordinates({
        lat: event.latlng.lat,
        lng: event.latlng.lng,
      });

      if (!nextCoordinates) {
        return;
      }

      logMapEvent("store-location-picker", "Map click selected coordinates", {
        coordinates: nextCoordinates,
      });
      onChange(nextCoordinates);
    },
  });

  return null;
}

export default function LocationConfirmationMap({
  coordinates,
  storeName,
  address,
  onChange,
}: LocationConfirmationMapProps) {
  const markerRef = useRef<LeafletMarker | null>(null);
  const normalizedCoordinates = useMemo(
    () => normalizeCoordinates(coordinates),
    [coordinates],
  );
  const fallbackCenter = DEFAULT_MAP_COORDINATES;
  const resolvedCenter = normalizedCoordinates ?? fallbackCenter;

  useEffect(() => {
    logMapEvent("store-location-picker", "Picker center updated", {
      center: resolvedCenter,
      selectedCoordinates: normalizedCoordinates,
    });
  }, [normalizedCoordinates, resolvedCenter]);

  const overlayContent = normalizedCoordinates ? (
    <MapInlineStatus
      title="Pin ready to confirm"
      description={`Selected coordinates: ${formatCoordinates(normalizedCoordinates)}.`}
    />
  ) : (
    <MapInlineStatus
      tone="warning"
      title="Tap to place the store pin"
      description="Address matching or current location is optional. You can place the pin manually on the default region and continue."
    />
  );

  return (
    <div className="relative z-0 overflow-hidden rounded-[24px] border border-white/10 bg-slate-950/80 shadow-[0_30px_80px_rgba(0,0,0,0.32)]">
      <LeafletMapSurface
        mapId="store-location-picker"
        center={resolvedCenter}
        zoom={normalizedCoordinates ? DEFAULT_PICKER_ZOOM : 13}
        scrollWheelZoom={false}
        className="h-[320px] min-h-[320px] w-full"
        mapClassName="h-[320px] min-h-[320px] w-full"
        mapStyle={{ width: "100%", height: "100%", minHeight: 320 }}
        overlayContent={overlayContent}
      >
        <Recenter coordinates={normalizedCoordinates} fallbackCenter={fallbackCenter} />
        <MapClickHandler onChange={onChange} />
        {normalizedCoordinates ? (
          <Marker
            position={toLeafletLatLng(normalizedCoordinates)}
            icon={selectedPinIcon}
            draggable
            ref={(marker) => {
              markerRef.current = marker;
            }}
            eventHandlers={{
              dragend: () => {
                const latLng = markerRef.current?.getLatLng();

                if (!latLng) {
                  return;
                }

                const nextCoordinates = normalizeCoordinates({
                  lat: latLng.lat,
                  lng: latLng.lng,
                });

                if (!nextCoordinates) {
                  return;
                }

                logMapEvent("store-location-picker", "Pin dragged to coordinates", {
                  coordinates: nextCoordinates,
                });
                onChange(nextCoordinates);
              },
            }}
          >
            <Popup className="neara-store-popup">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-100">
                  {storeName || "New Store"}
                </p>
                <p className="text-xs text-slate-300">
                  {address || "Drag the pin or tap the map to fine-tune the location."}
                </p>
              </div>
            </Popup>
          </Marker>
        ) : null}
      </LeafletMapSurface>
    </div>
  );
}
