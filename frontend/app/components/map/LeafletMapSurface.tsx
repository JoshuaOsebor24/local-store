"use client";

import type { CSSProperties, ErrorInfo, ReactNode } from "react";
import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LeafletEventHandlerFnMap, Map as LeafletMap } from "leaflet";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import {
  MAP_TILE_LOAD_TIMEOUT_MS,
  createMapTileProviders,
  logMapEvent,
  toLeafletLatLng,
  type Coordinates,
} from "../../lib/mapRuntime";

type MapInlineStatusProps = {
  tone?: "info" | "warning" | "error";
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

type MapSurfaceProps = {
  mapId: string;
  center: Coordinates;
  zoom: number;
  children?: ReactNode;
  className?: string;
  mapClassName?: string;
  mapStyle?: CSSProperties;
  scrollWheelZoom?: boolean;
  zoomControl?: boolean;
  overlayContent?: ReactNode;
};

type ContainerSizeSnapshot = {
  height: number;
  isReady: boolean;
  width: number;
};

type MapBoundaryProps = {
  children: ReactNode;
  onRetry: () => void;
};

type MapBoundaryState = {
  hasError: boolean;
};

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

const MIN_CONTAINER_RENDER_SIZE_PX = 64;

function measureContainerSize(element: HTMLElement): ContainerSizeSnapshot {
  const rect = element.getBoundingClientRect();
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);

  return {
    height,
    isReady: width >= MIN_CONTAINER_RENDER_SIZE_PX && height >= MIN_CONTAINER_RENDER_SIZE_PX,
    width,
  };
}

export function MapInlineStatus({
  tone = "info",
  title,
  description,
  actionLabel,
  onAction,
}: MapInlineStatusProps) {
  const toneClasses =
    tone === "error"
      ? "border-rose-400/30 bg-rose-500/14 text-rose-50"
      : tone === "warning"
        ? "border-amber-400/30 bg-amber-500/14 text-amber-50"
        : "border-white/10 bg-slate-950/82 text-slate-100";

  return (
    <div
      className={joinClassNames(
        "pointer-events-auto max-w-sm rounded-2xl border px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.34)] backdrop-blur-xl",
        toneClasses,
      )}
    >
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-5 opacity-90">{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 inline-flex items-center rounded-full border border-white/10 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15 active:scale-95"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

class MapBoundary extends Component<MapBoundaryProps, MapBoundaryState> {
  state: MapBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logMapEvent(
      "LeafletMapSurface",
      "Map runtime crashed",
      {
        componentStack: info.componentStack,
        errorMessage: error.message,
      },
      "error",
    );
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="relative h-full min-h-[320px] w-full overflow-hidden rounded-[24px] bg-[#0a0f16]">
          <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_46%),linear-gradient(180deg,_rgba(2,6,23,0.92)_0%,_rgba(2,6,23,0.98)_100%)] p-4">
            <MapInlineStatus
              tone="error"
              title="Map failed to start"
              description="The interactive map crashed before it could render. Retry to remount the map cleanly."
              actionLabel="Retry map"
              onAction={this.props.onRetry}
            />
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function MapLifecycleController({
  mapId,
  center,
  onContainerSizeChange,
  onMapReady,
}: {
  mapId: string;
  center: Coordinates;
  onContainerSizeChange: (snapshot: ContainerSizeSnapshot) => void;
  onMapReady: (map: LeafletMap) => void;
}) {
  const map = useMap();
  const initialCenterRef = useRef(center);
  const lastContainerKeyRef = useRef("");

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  useEffect(() => {
    logMapEvent(mapId, "Map component mounted", {
      center: toLeafletLatLng(initialCenterRef.current),
    });

    return () => {
      logMapEvent(mapId, "Map component unmounted");
    };
  }, [mapId]);

  useEffect(() => {
    let frameId = 0;
    let timeoutId = 0;
    let lateTimeoutId = 0;

    const reportContainerSize = (reason: string) => {
      const snapshot = measureContainerSize(map.getContainer());
      const nextKey = `${snapshot.width}:${snapshot.height}:${snapshot.isReady ? "ready" : "waiting"}`;

      onContainerSizeChange(snapshot);

      if (lastContainerKeyRef.current !== nextKey) {
        lastContainerKeyRef.current = nextKey;
        logMapEvent(mapId, "Map container size measured", {
          reason,
          size: snapshot,
        });
      }

      return snapshot;
    };

    const invalidateMap = (reason: string) => {
      cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const size = reportContainerSize(reason);
        logMapEvent(mapId, "Calling map.invalidateSize()", {
          reason,
          size,
        });
        map.invalidateSize(false);
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        invalidateMap("visibilitychange");
      }
    };
    const handleWindowResize = () => {
      invalidateMap("window-resize");
    };
    const handleOrientationChange = () => {
      invalidateMap("orientationchange");
    };
    const handlePageShow = () => {
      invalidateMap("pageshow");
    };
    const handleWindowFocus = () => {
      invalidateMap("window-focus");
    };

    invalidateMap("mount");
    timeoutId = window.setTimeout(() => {
      invalidateMap("post-mount-timeout");
    }, 220);
    lateTimeoutId = window.setTimeout(() => {
      invalidateMap("late-mount-timeout");
    }, 900);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            invalidateMap("resize-observer");
          })
        : null;

    const container = map.getContainer();
    resizeObserver?.observe(container);

    if (container.parentElement) {
      resizeObserver?.observe(container.parentElement);
    }

    window.addEventListener("resize", handleWindowResize);
    window.addEventListener("orientationchange", handleOrientationChange);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      window.clearTimeout(lateTimeoutId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", handleWindowResize);
      window.removeEventListener("orientationchange", handleOrientationChange);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [map, mapId, onContainerSizeChange]);

  return null;
}

function LeafletMapSurfaceInner({
  mapId,
  center,
  zoom,
  children,
  className,
  mapClassName,
  mapStyle,
  scrollWheelZoom = true,
  zoomControl = true,
  overlayContent = null,
}: MapSurfaceProps) {
  const providers = useMemo(() => createMapTileProviders(), []);
  const [providerIndex, setProviderIndex] = useState(0);
  const [retryNonce, setRetryNonce] = useState(0);
  const [containerSize, setContainerSize] = useState<ContainerSizeSnapshot>({
    height: 0,
    isReady: false,
    width: 0,
  });
  const [tileState, setTileState] = useState<
    "initializing" | "loading" | "ready" | "error"
  >("initializing");
  const [loadFailureMessage, setLoadFailureMessage] = useState("");
  const successfulLoadRef = useRef(false);
  const providerSwitchHandledRef = useRef(false);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const containerSizeRef = useRef<ContainerSizeSnapshot>({
    height: 0,
    isReady: false,
    width: 0,
  });
  const tileMetricsRef = useRef({
    attempted: 0,
    failed: 0,
    loaded: 0,
  });
  const activeProvider = providers[Math.min(providerIndex, providers.length - 1)];
  const providerSessionKey = `${activeProvider.id}:${providerIndex}:${retryNonce}`;
  const containerReady = containerSize.isReady;

  const inspectVisibleTiles = useCallback(() => {
    const container = mapInstanceRef.current?.getContainer();

    if (!container) {
      return {
        loadedTileElements: 0,
        visibleTileElements: 0,
      };
    }

    const loadedTiles = Array.from(
      container.querySelectorAll<HTMLImageElement>(".leaflet-tile-loaded"),
    );

    const visibleTileElements = loadedTiles.filter((tile) => {
      const style = window.getComputedStyle(tile);
      const rect = tile.getBoundingClientRect();

      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity || "1") > 0 &&
        rect.width > 0 &&
        rect.height > 0 &&
        tile.naturalWidth > 0 &&
        tile.naturalHeight > 0
      );
    }).length;

    return {
      loadedTileElements: loadedTiles.length,
      visibleTileElements,
    };
  }, []);

  useEffect(() => {
    containerSizeRef.current = containerSize;
  }, [containerSize]);

  useEffect(() => {
    successfulLoadRef.current = false;
    providerSwitchHandledRef.current = false;
    tileMetricsRef.current = {
      attempted: 0,
      failed: 0,
      loaded: 0,
    };
    logMapEvent(mapId, "Map tile provider activated", {
      containerSize: containerSizeRef.current,
      provider: activeProvider.id,
      retryNonce,
    });
  }, [activeProvider.id, mapId, retryNonce]);

  useEffect(() => {
    if (!containerReady) {
      logMapEvent(mapId, "Map waiting for measurable container size", {
        containerSize: containerSizeRef.current,
        provider: activeProvider.id,
      });
      return;
    }

    const timeoutId = window.setTimeout(() => {
      const metrics = tileMetricsRef.current;

      if (metrics.loaded > 0) {
        successfulLoadRef.current = true;
        setTileState("ready");
        setLoadFailureMessage("");
        logMapEvent(mapId, "Map tiles partially loaded before timeout", {
          containerSize: containerSizeRef.current,
          provider: activeProvider.id,
          tileMetrics: metrics,
        });
        return;
      }

      if (providerIndex < providers.length - 1) {
        providerSwitchHandledRef.current = true;
        const nextProviderIndex = providerIndex + 1;

        logMapEvent(
          mapId,
          "Primary tile provider timed out; switching provider",
          {
            containerSize: containerSizeRef.current,
            from: activeProvider.id,
            to: providers[nextProviderIndex]?.id,
            timeoutMs: MAP_TILE_LOAD_TIMEOUT_MS,
            tileMetrics: metrics,
          },
          "warn",
        );

        setTileState("initializing");
        setLoadFailureMessage("");
        setProviderIndex(nextProviderIndex);
        return;
      }

      logMapEvent(
        mapId,
        "Map tiles timed out",
        {
          containerSize: containerSizeRef.current,
          provider: activeProvider.id,
          tileMetrics: metrics,
          timeoutMs: MAP_TILE_LOAD_TIMEOUT_MS,
        },
        "error",
      );
      setTileState("error");
      setLoadFailureMessage("Map tiles took too long to load.");
    }, MAP_TILE_LOAD_TIMEOUT_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    activeProvider.id,
    containerReady,
    mapId,
    providerIndex,
    providers,
    retryNonce,
  ]);

  const switchToNextProvider = useCallback(() => {
    if (providerSwitchHandledRef.current || providerIndex >= providers.length - 1) {
      return false;
    }

    providerSwitchHandledRef.current = true;
    const nextProviderIndex = providerIndex + 1;

    logMapEvent(
      mapId,
      "Map tiles failed; switching provider",
      {
        containerSize: containerSizeRef.current,
        from: activeProvider.id,
        tileMetrics: tileMetricsRef.current,
        to: providers[nextProviderIndex]?.id,
      },
      "warn",
    );

    setTileState("initializing");
    setLoadFailureMessage("");
    setProviderIndex(nextProviderIndex);
    return true;
  }, [activeProvider.id, mapId, providerIndex, providers]);

  const handleRetry = useCallback(() => {
    logMapEvent(mapId, "Map retry requested", {
      containerSize: containerSizeRef.current,
      previousProvider: activeProvider.id,
    });
    successfulLoadRef.current = false;
    providerSwitchHandledRef.current = false;
    tileMetricsRef.current = {
      attempted: 0,
      failed: 0,
      loaded: 0,
    };
    setLoadFailureMessage("");
    setTileState("initializing");
    setProviderIndex(0);
    setRetryNonce((current) => current + 1);
  }, [activeProvider.id, mapId]);

  useEffect(() => {
    if (tileState !== "ready") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      const tileAudit = inspectVisibleTiles();

      logMapEvent(mapId, "Visible tile audit completed", {
        containerSize: containerSizeRef.current,
        provider: activeProvider.id,
        tileAudit,
        tileMetrics: tileMetricsRef.current,
      });

      if (tileAudit.visibleTileElements > 0) {
        return;
      }

      logMapEvent(
        mapId,
        "Map reported ready but no visible tile elements were painted",
        {
          containerSize: containerSizeRef.current,
          provider: activeProvider.id,
          tileAudit,
          tileMetrics: tileMetricsRef.current,
        },
        "warn",
      );

      const switched = switchToNextProvider();

      if (!switched) {
        setTileState("error");
        setLoadFailureMessage("Map tiles loaded but never became visible.");
      }
    }, 180);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [activeProvider.id, inspectVisibleTiles, mapId, switchToNextProvider, tileState]);

  const handleContainerSizeChange = useCallback(
    (snapshot: ContainerSizeSnapshot) => {
      setContainerSize((current) => {
        if (
          current.width === snapshot.width &&
          current.height === snapshot.height &&
          current.isReady === snapshot.isReady
        ) {
          return current;
        }

        return snapshot;
      });

      if (snapshot.isReady && successfulLoadRef.current && tileState !== "ready") {
        setTileState("ready");
        setLoadFailureMessage("");
        logMapEvent(mapId, "Map became ready after container size settled", {
          containerSize: snapshot,
          provider: activeProvider.id,
          tileMetrics: tileMetricsRef.current,
        });
      }
    },
    [activeProvider.id, mapId, tileState],
  );

  const tileEventHandlers = useMemo<LeafletEventHandlerFnMap>(() => {
    return {
      loading: () => {
        tileMetricsRef.current = {
          attempted: 0,
          failed: 0,
          loaded: 0,
        };
        if (!successfulLoadRef.current) {
          setTileState("loading");
        }
        logMapEvent(mapId, "Tile layer loading started", {
          containerSize: containerSizeRef.current,
          provider: activeProvider.id,
        });
      },
      tileloadstart: () => {
        tileMetricsRef.current.attempted += 1;
      },
      tileload: () => {
        tileMetricsRef.current.loaded += 1;
        successfulLoadRef.current = true;

        if (tileMetricsRef.current.loaded === 1) {
          logMapEvent(mapId, "Map tile loaded successfully", {
            containerSize: containerSizeRef.current,
            provider: activeProvider.id,
            tileMetrics: tileMetricsRef.current,
          });
        }

        if (containerReady) {
          providerSwitchHandledRef.current = true;
          setTileState("ready");
          setLoadFailureMessage("");
        }
      },
      load: () => {
        const metrics = tileMetricsRef.current;

        logMapEvent(mapId, "Tile layer load cycle finished", {
          containerSize: containerSizeRef.current,
          provider: activeProvider.id,
          tileMetrics: metrics,
        });

        if (metrics.loaded > 0) {
          successfulLoadRef.current = true;
          providerSwitchHandledRef.current = true;

          if (containerReady) {
            setTileState("ready");
            setLoadFailureMessage("");
          }

          return;
        }

        const switched = switchToNextProvider();

        if (!switched) {
          setTileState("error");
          setLoadFailureMessage("The map provider finished without any visible tiles.");
          logMapEvent(
            mapId,
            "All visible tiles failed to render",
            {
              containerSize: containerSizeRef.current,
              provider: activeProvider.id,
              tileMetrics: metrics,
            },
            "error",
          );
        }
      },
      tileerror: (event) => {
        tileMetricsRef.current.failed += 1;
        logMapEvent(
          mapId,
          "Tile load failure",
          {
            containerSize: containerSizeRef.current,
            tileMetrics: tileMetricsRef.current,
            provider: activeProvider.id,
            tileUrl:
              typeof event === "object" && event && "tile" in event
                ? (event.tile as HTMLImageElement | undefined)?.src || null
                : null,
          },
          "warn",
        );
      },
    };
  }, [
    activeProvider.id,
    containerReady,
    mapId,
    switchToNextProvider,
  ]);

  const showBlockingOverlay = tileState !== "ready";

  return (
    <div
      className={joinClassNames(
        "relative h-full min-h-[320px] w-full overflow-hidden bg-[#0a0f16]",
        className,
      )}
    >
      <MapContainer
        center={toLeafletLatLng(center)}
        zoom={zoom}
        scrollWheelZoom={scrollWheelZoom}
        zoomControl={zoomControl}
        className={joinClassNames("h-full w-full", mapClassName)}
        style={mapStyle}
        whenReady={() => {
          console.log("Map initialized", {
            mapId,
            provider: activeProvider.id,
            zoom,
          });
          logMapEvent(mapId, "Leaflet map instance ready", {
            center: toLeafletLatLng(center),
            containerSize: containerSizeRef.current,
            provider: activeProvider.id,
            zoom,
          });
        }}
      >
        <MapLifecycleController
          mapId={mapId}
          center={center}
          onContainerSizeChange={handleContainerSizeChange}
          onMapReady={(map) => {
            mapInstanceRef.current = map;
          }}
        />
        <TileLayer
          key={providerSessionKey}
          attribution={activeProvider.attribution}
          url={activeProvider.url}
          tileSize={activeProvider.tileSize}
          zoomOffset={activeProvider.zoomOffset}
          eventHandlers={tileEventHandlers}
        />
        {children}
      </MapContainer>

      {showBlockingOverlay ? (
        <div className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_48%),linear-gradient(180deg,_rgba(2,6,23,0.88)_0%,_rgba(2,6,23,0.96)_100%)] p-4">
          {tileState === "error" ? (
            <MapInlineStatus
              tone="error"
              title="Map failed to load"
              description={`${loadFailureMessage || "The map provider did not return usable tiles."} Retry to reload the map.`}
              actionLabel="Retry map"
              onAction={handleRetry}
            />
          ) : (
            <MapInlineStatus
              title={containerReady ? "Loading map" : "Preparing map surface"}
              description={
                containerReady
                  ? "Preparing the map surface and tile provider."
                  : "Waiting for the map container to finish sizing before requesting tiles."
              }
            />
          )}
        </div>
      ) : null}

      {overlayContent ? (
        <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] flex flex-col gap-3">
          {overlayContent}
        </div>
      ) : null}
    </div>
  );
}

export default function LeafletMapSurface(props: MapSurfaceProps) {
  const [boundaryNonce, setBoundaryNonce] = useState(0);

  return (
    <MapBoundary
      key={boundaryNonce}
      onRetry={() => setBoundaryNonce((current) => current + 1)}
    >
      <LeafletMapSurfaceInner {...props} />
    </MapBoundary>
  );
}
