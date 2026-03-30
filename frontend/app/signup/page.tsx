"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import Button from "../components/Button";
import InlineNotice from "../components/InlineNotice";
import SideNavigationDrawer from "../components/SideNavigationDrawer";
import TextField from "../components/TextField";
import { apiRequest, buildJsonHeaders, getApiBase } from "../lib/apiBase";
import { navigateBackOrFallback } from "../lib/backNavigation";
import { useAuthState } from "../lib/auth";
import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
  logDevWarn,
} from "../lib/devLogger";
import {
  formatCoordinates,
  logMapEvent,
  normalizeCoordinates,
  requestCurrentBrowserLocation,
  type Coordinates,
} from "../lib/mapRuntime";
import { AUTH_MESSAGES, getAuthRequestMessage } from "../lib/messages";
import { fetchOwnerStores } from "../lib/ownerStore";
import { storeStoredSession } from "../lib/session";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";
import AddressSearchHelper from "./components/AddressSearchHelper";
import {
  fetchMapboxPlaceSuggestions,
  geocodeMapboxAddress,
  getMapboxAutocompleteUrl,
  getMapboxRequestDetails,
  reverseGeocodeMapboxCoordinates,
  type MapboxAddressSuggestion,
} from "../lib/mapboxGeocoding";

const LocationConfirmationMap = dynamic(
  () => import("./components/LocationConfirmationMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[280px] items-center justify-center rounded-[24px] border border-white/10 bg-slate-950/80 text-sm text-slate-400">
        Loading map preview...
      </div>
    ),
  },
);

const CATEGORY_OPTIONS = [
  "Grocery",
  "Bakery",
  "Pharmacy",
  "Restaurant",
  "Beauty",
  "Electronics",
  "Home",
  "Fashion",
  "Services",
];

const CUSTOM_CATEGORY_VALUE = "__custom__";
const MAX_STORE_IMAGE_SIZE_BYTES = 12 * 1024 * 1024;
const MAX_STORE_IMAGE_DIMENSION = 1200;
const ADDRESS_SEARCH_DEBOUNCE_MS = 260;
const STORE_SIGNUP_DRAFT_KEY = "neara-owner-signup-map-draft:v1";

const STEP_META = [
  {
    eyebrow: "Step 1",
    title: "Owner account",
    description: "Create the owner identity that will manage this store later.",
  },
  {
    eyebrow: "Step 2",
    title: "Store details",
    description: "Add the business details customers will see across Neara.",
  },
  {
    eyebrow: "Step 3",
    title: "Confirm location",
    description: "We’ll pin the store from the address or your current location.",
  },
] as const;

type StepIndex = 0 | 1 | 2;

type FormState = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  ownerPhone: string;
  storeName: string;
  category: string;
  storePhone: string;
  storeDescription: string;
  imageUrl: string;
  country: string;
  stateRegion: string;
  address: string;
};

type LocationState = {
  coordinates: Coordinates | null;
  source: "address" | "current" | "manual" | null;
  resolvedAddress: string;
};

type AddressSuggestion = MapboxAddressSuggestion;

type FieldErrors = Partial<Record<keyof FormState | "location", string>>;
type Notice = { type: "success" | "error"; text: string } | null;
type StoreSignupDraft = {
  storeName: string;
  category: string;
  storePhone: string;
  storeDescription: string;
  imageUrl: string;
  country: string;
  stateRegion: string;
  address: string;
  location: LocationState;
  isLocationConfirmed: boolean;
};

const initialFormState: FormState = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
  ownerPhone: "",
  storeName: "",
  category: "Grocery",
  storePhone: "",
  storeDescription: "",
  imageUrl: "",
  country: "Nigeria",
  stateRegion: "",
  address: "",
};

function readStoredSignupDraft() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawDraft = window.localStorage.getItem(STORE_SIGNUP_DRAFT_KEY);

    if (!rawDraft) {
      return null;
    }

    const parsed = JSON.parse(rawDraft) as Partial<StoreSignupDraft>;
    const coordinates = normalizeCoordinates(parsed.location?.coordinates);

    return {
      storeName: typeof parsed.storeName === "string" ? parsed.storeName : "",
      category: typeof parsed.category === "string" ? parsed.category : initialFormState.category,
      storePhone: typeof parsed.storePhone === "string" ? parsed.storePhone : "",
      storeDescription:
        typeof parsed.storeDescription === "string" ? parsed.storeDescription : "",
      imageUrl: typeof parsed.imageUrl === "string" ? parsed.imageUrl : "",
      country: typeof parsed.country === "string" ? parsed.country : initialFormState.country,
      stateRegion: typeof parsed.stateRegion === "string" ? parsed.stateRegion : "",
      address: typeof parsed.address === "string" ? parsed.address : "",
      location: {
        coordinates,
        source:
          parsed.location?.source === "address" ||
          parsed.location?.source === "current" ||
          parsed.location?.source === "manual"
            ? parsed.location.source
            : null,
        resolvedAddress:
          typeof parsed.location?.resolvedAddress === "string"
            ? parsed.location.resolvedAddress
            : "",
      } satisfies LocationState,
      isLocationConfirmed: Boolean(coordinates && parsed.isLocationConfirmed),
    } satisfies StoreSignupDraft;
  } catch (error) {
    logMapEvent(
      "store-signup",
      "Failed to read signup draft",
      {
        errorMessage: error instanceof Error ? error.message : String(error),
      },
      "warn",
    );
    return null;
  }
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function hasValidPhone(value: string) {
  return value.replace(/\D/g, "").length >= 7;
}

function getFieldValidationError(field: keyof FormState, form: FormState) {
  switch (field) {
    case "fullName":
      return form.fullName.trim() ? undefined : "Full name is required";
    case "email":
      if (!form.email.trim()) return "Email is required";
      return isValidEmail(form.email.trim()) ? undefined : "Enter a valid email address";
    case "password":
      if (!form.password) return "Password is required";
      return form.password.length >= 6 ? undefined : "Password must be at least 6 characters";
    case "confirmPassword":
      if (!form.confirmPassword) return "Confirm your password";
      return form.confirmPassword === form.password ? undefined : "Passwords do not match";
    case "ownerPhone":
      if (!form.ownerPhone.trim()) return "Owner phone number is required";
      return hasValidPhone(form.ownerPhone) ? undefined : "Enter a valid phone number";
    case "storeName":
      return form.storeName.trim() ? undefined : "Store name is required";
    case "category":
      return form.category.trim() ? undefined : "Category is required";
    case "storePhone":
      if (!form.storePhone.trim()) return "Store phone number is required";
      return hasValidPhone(form.storePhone) ? undefined : "Enter a valid phone number";
    case "storeDescription":
      if (!form.storeDescription.trim()) return "Store description is required";
      return form.storeDescription.trim().length >= 20
        ? undefined
        : "Add a little more detail about the store";
    case "country":
      return form.country.trim() ? undefined : "Country is required";
    case "stateRegion":
      return form.stateRegion.trim() ? undefined : "State is required";
    case "address":
      if (!form.address.trim()) return "Store address is required";
      return form.address.trim().length >= 8 ? undefined : "Enter a clearer address";
    case "imageUrl":
      return undefined;
    default:
      return undefined;
  }
}

function formatCoordinateSummary(coordinates: Coordinates | null) {
  if (!coordinates) return "Awaiting confirmed pin";
  return formatCoordinates(coordinates);
}

function buildAddressLookupQuery(address: string, stateRegion: string, country: string) {
  const normalizedAddress = address.trim();
  const normalizedAddressLower = normalizedAddress.toLowerCase();

  return [normalizedAddress, stateRegion.trim(), country.trim()]
    .filter(Boolean)
    .filter((value, index) => {
      if (index === 0) return true;
      return !normalizedAddressLower.includes(value.toLowerCase());
    })
    .join(", ");
}

function isAbortLikeError(error: unknown) {
  if (!error) return false;

  if (error instanceof Error) {
    return error.name === "AbortError" || error.message.toLowerCase().includes("aborted");
  }

  return typeof error === "string" && error.toLowerCase().includes("aborted");
}

function logOwnerSignupStep(step: string, details?: Record<string, unknown>) {
  logDevInfo("store-mode", step, details);
}

function logOwnerSignupError(step: string, error: unknown, details?: Record<string, unknown>) {
  logDevFailure("store-mode", step, error, details);
}

function buildOwnerSignupResponseSummary(data: unknown) {
  if (!data || typeof data !== "object") {
    return {
      hasData: false,
    };
  }

  const typedData = data as {
    meta?: { completedSteps?: unknown; usedExistingUser?: unknown };
    store?: { id?: unknown };
    token?: unknown;
    user?: unknown;
  };

  return {
    completedStepsCount: Array.isArray(typedData.meta?.completedSteps)
      ? typedData.meta.completedSteps.length
      : 0,
    hasData: true,
    hasStore: Boolean(typedData.store),
    hasToken: typeof typedData.token === "string" && typedData.token.length > 0,
    hasUser: Boolean(typedData.user && typeof typedData.user === "object"),
    storeId: typedData.store?.id ?? null,
    usedExistingUser: typedData.meta?.usedExistingUser ?? null,
  };
}

function inputClass(hasError: boolean) {
  return [
    "w-full rounded-2xl border bg-slate-950/70 px-4 py-3.5 text-[16px] text-slate-100 outline-none transition duration-200 placeholder:text-slate-500",
    hasError
      ? "border-rose-400/60 focus:border-rose-300 focus:ring-2 focus:ring-rose-400/20"
      : "border-white/10 focus:border-blue-400/70 focus:ring-2 focus:ring-blue-500/25",
  ].join(" ");
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Image read failed"));
    };

    reader.onerror = () => {
      reject(reader.error ?? new Error("Image read failed"));
    };

    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image preview failed"));
    image.src = dataUrl;
  });
}

async function optimizeStoreImage(file: File) {
  const dataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(dataUrl);
  const maxSide = Math.max(image.naturalWidth, image.naturalHeight);

  if (maxSide <= MAX_STORE_IMAGE_DIMENSION) {
    return dataUrl;
  }

  const scale = MAX_STORE_IMAGE_DIMENSION / maxSide;
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    return dataUrl;
  }

  context.drawImage(image, 0, 0, width, height);

  if (file.type === "image/png") {
    return canvas.toDataURL("image/png");
  }

  return canvas.toDataURL("image/jpeg", 0.84);
}

function SignupPageContent() {
  const router = useRouter();
  const apiBase = getApiBase();
  const authState = useAuthState();

  const [step, setStep] = useState<StepIndex>(0);
  const [form, setForm] = useState<FormState>(initialFormState);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [location, setLocation] = useState<LocationState>({
    coordinates: null,
    source: null,
    resolvedAddress: "",
  });
  const [isLocationConfirmed, setIsLocationConfirmed] = useState(false);
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [locationMessage, setLocationMessage] = useState(
    "Add an address, use current location, or place the pin manually on the map.",
  );
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [addressSearchState, setAddressSearchState] = useState<
    "idle" | "loading" | "ready" | "empty" | "error"
  >("idle");
  const [addressSearchErrorMessage, setAddressSearchErrorMessage] = useState("");
  const [isAddressSearching, setIsAddressSearching] = useState(false);
  const [isAddressDropdownOpen, setIsAddressDropdownOpen] = useState(false);
  const [isAddressInputFocused, setIsAddressInputFocused] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [lastResolvedLocationQuery, setLastResolvedLocationQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUsingCurrentLocation, setIsUsingCurrentLocation] = useState(false);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [profileHref, setProfileHref] = useState("/owner-login");
  const [selectedImageName, setSelectedImageName] = useState("");
  const [hasHydratedDraft, setHasHydratedDraft] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addressBlurTimeoutRef = useRef<number | null>(null);
  const addressAutocompleteRequestIdRef = useRef(0);

  const activeStep = STEP_META[step];
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ?? "";
  const categorySelectValue = CATEGORY_OPTIONS.includes(form.category)
    ? form.category
    : CUSTOM_CATEGORY_VALUE;
  const isCustomCategory = categorySelectValue === CUSTOM_CATEGORY_VALUE;
  const addressLookupQuery = buildAddressLookupQuery(
    form.address,
    form.stateRegion,
    form.country,
  );

  const fieldSummary = useMemo(
    () => [
      { label: "Owner", value: form.fullName || "Pending" },
      { label: "Store", value: form.storeName || "Pending" },
      {
        label: "Address",
        value: location.resolvedAddress || addressLookupQuery || "Pending",
      },
      {
        label: "Pin",
        value:
          location.source === "current"
            ? "Current location"
            : location.source === "manual"
              ? "Adjusted on map"
              : location.source === "address"
                ? "Matched from address"
                : "Pending",
      },
    ],
    [addressLookupQuery, form.fullName, form.storeName, location.resolvedAddress, location.source],
  );
  const hasSelectedAddressSuggestion =
    step === 1 &&
    location.source === "address" &&
    Boolean(location.coordinates) &&
    Boolean(location.resolvedAddress) &&
    location.resolvedAddress.trim() === form.address.trim();
  const shouldShowAddressHelper =
    !hasSelectedAddressSuggestion &&
    (isAddressInputFocused || form.address.trim().length > 0 || addressSearchState === "empty");
  const addressHelperMode =
    addressSearchState === "empty" && !isAddressSearching ? "empty" : "guidance";

  useEffect(() => {
    if (typeof window === "undefined") return;

    const hasToken = mapboxToken.length > 0;

    logDevInfo("store-mode", "mapbox token status", {
      hasToken,
      isPublicToken: mapboxToken.startsWith("pk."),
      tokenLength: mapboxToken.length,
    });

    if (!hasToken) {
      logDevWarn("store-mode", "mapbox token missing", {
        message: "Address autocomplete is disabled.",
      });
    }
  }, [mapboxToken]);

  useEffect(() => {
    const token = authState.token;

    if (!token) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const redirectExistingOwner = async () => {
      try {
        logDevStart("store-mode", "existing owner lookup", {
          requestUrl: `${apiBase}/stores/owner/me`,
        });
        const result = await fetchOwnerStores({
          apiBase,
          signal: controller.signal,
          token,
        });

        if (
          cancelled ||
          result.status !== "ok" ||
          result.stores.length === 0 ||
          !result.stores[0]?.id
        ) {
          logDevInfo("store-mode", "existing owner lookup result", {
            requestUrl: `${apiBase}/stores/owner/me`,
            status: result.status,
            storeCount: result.stores.length,
          });
          return;
        }

        logDevSuccess("store-mode", "existing owner lookup", {
          requestUrl: `${apiBase}/stores/owner/me`,
          status: result.status,
          storeId: result.stores[0].id,
          storeCount: result.stores.length,
        });
        logMapEvent("store-signup", "Existing store owner entered signup flow", {
          storeId: result.stores[0].id,
        });
        startTransition(() => {
          router.replace(`/store/${result.stores[0].id}`);
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        logDevFailure("store-mode", "existing owner lookup", error, {
          requestUrl: `${apiBase}/stores/owner/me`,
        });
      }
    };

    void redirectExistingOwner();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, authState.token, router]);

  useEffect(() => {
    const draft = readStoredSignupDraft();

    if (!draft) {
      setHasHydratedDraft(true);
      return;
    }

    logMapEvent("store-signup", "Restoring saved signup draft", {
      coordinates: draft.location.coordinates,
      isLocationConfirmed: draft.isLocationConfirmed,
    });

    setForm((current) => ({
      ...current,
      storeName: draft.storeName,
      category: draft.category,
      storePhone: draft.storePhone,
      storeDescription: draft.storeDescription,
      imageUrl: draft.imageUrl,
      country: draft.country,
      stateRegion: draft.stateRegion,
      address: draft.address,
    }));
    setLocation(draft.location);
    setIsLocationConfirmed(draft.isLocationConfirmed);
    setLocationStatus(draft.location.coordinates ? "ready" : "idle");
    setLocationMessage(
      draft.location.coordinates
        ? "Saved pin restored. Confirm it again if you make changes."
        : "Add an address, use current location, or place the pin manually on the map.",
    );
    setHasHydratedDraft(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!hasHydratedDraft) {
      return;
    }

    const draft: StoreSignupDraft = {
      storeName: form.storeName,
      category: form.category,
      storePhone: form.storePhone,
      storeDescription: form.storeDescription,
      imageUrl: form.imageUrl,
      country: form.country,
      stateRegion: form.stateRegion,
      address: form.address,
      location,
      isLocationConfirmed,
    };

    const hasMeaningfulDraft =
      Boolean(form.storeName.trim()) ||
      Boolean(form.storePhone.trim()) ||
      Boolean(form.storeDescription.trim()) ||
      Boolean(form.imageUrl.trim()) ||
      Boolean(form.stateRegion.trim()) ||
      Boolean(form.address.trim()) ||
      Boolean(location.coordinates) ||
      isLocationConfirmed;

    if (!hasMeaningfulDraft) {
      window.localStorage.removeItem(STORE_SIGNUP_DRAFT_KEY);
      return;
    }

    window.localStorage.setItem(STORE_SIGNUP_DRAFT_KEY, JSON.stringify(draft));
  }, [
    hasHydratedDraft,
    form.address,
    form.category,
    form.country,
    form.imageUrl,
    form.stateRegion,
    form.storeDescription,
    form.storeName,
    form.storePhone,
    isLocationConfirmed,
    location,
  ]);

  useEffect(() => {
    setProfileHref(authState.token ? "/profile" : "/owner-login");
  }, [authState.token]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const prev = {
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    };

    const preventScroll = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest("#home-side-drawer")) return;
      event.preventDefault();
    };

    if (isNavOpen) {
      const scrollY = window.scrollY;
      body.style.overflow = "hidden";
      body.style.position = "fixed";
      body.style.top = `-${scrollY}px`;
      body.style.width = "100%";
      html.style.overflow = "hidden";
      document.addEventListener("touchmove", preventScroll, { passive: false });
    } else {
      const scrollY = body.style.top ? -parseInt(body.style.top, 10) : 0;
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      html.style.overflow = prev.htmlOverflow;
      if (scrollY) window.scrollTo(0, scrollY);
    }

    return () => {
      document.removeEventListener("touchmove", preventScroll);
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      html.style.overflow = prev.htmlOverflow;
    };
  }, [isNavOpen]);

  useEffect(() => {
    if (!isNavOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsNavOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isNavOpen]);

  const setFieldValue = useCallback(
    (field: keyof FormState, value: string) => {
      let nextForm = form;

      setForm((current) => {
        nextForm = {
          ...current,
          [field]: value,
        };
        return nextForm;
      });

      setErrors((current) => {
        const next = { ...current };
        const fieldError = getFieldValidationError(field, nextForm);

        if (fieldError) {
          next[field] = fieldError;
        } else {
          delete next[field];
        }

        if (field === "password" || field === "confirmPassword") {
          const passwordError = getFieldValidationError("password", nextForm);
          const confirmPasswordError = getFieldValidationError("confirmPassword", nextForm);

          if (passwordError) {
            next.password = passwordError;
          } else {
            delete next.password;
          }

          if (confirmPasswordError) {
            next.confirmPassword = confirmPasswordError;
          } else {
            delete next.confirmPassword;
          }
        }

        if (field === "address" || field === "stateRegion" || field === "country") {
          delete next.location;
        }
        return next;
      });

      if (field === "address" || field === "stateRegion" || field === "country") {
        setIsLocationConfirmed(false);
        setLocation((current) => ({
          ...current,
          resolvedAddress: nextForm.address.trim(),
        }));
        setLocationStatus(location.coordinates ? "ready" : "idle");
        setLocationMessage(
          location.coordinates
            ? "Address updated. Reconfirm the pin on the map."
            : "Add an address, use current location, or place the pin manually on the map.",
        );
      }

      setNotice(null);
    },
    [form, location.coordinates],
  );

  const handleFieldBlur = useCallback(
    (field: keyof FormState) => {
      setErrors((current) => {
        const next = { ...current };
        const fieldError = getFieldValidationError(field, form);

        if (fieldError) {
          next[field] = fieldError;
        } else {
          delete next[field];
        }

        if (field === "password" || field === "confirmPassword") {
          const passwordError = getFieldValidationError("password", form);
          const confirmPasswordError = getFieldValidationError("confirmPassword", form);

          if (passwordError) {
            next.password = passwordError;
          } else {
            delete next.password;
          }

          if (confirmPasswordError) {
            next.confirmPassword = confirmPasswordError;
          } else {
            delete next.confirmPassword;
          }
        }

        return next;
      });
    },
    [form],
  );

  const applyAddressMatch = useCallback(
    (
      resolvedAddress: string,
      coordinates: Coordinates,
      message: string,
      options?: { updateFormAddress?: boolean },
    ) => {
      const normalizedMatchCoordinates = normalizeCoordinates(coordinates);

      if (!normalizedMatchCoordinates) {
        logMapEvent(
          "store-signup",
          "Address match returned invalid coordinates",
          {
            coordinates,
            resolvedAddress,
          },
          "warn",
        );
        setLocationStatus("error");
        setLocationMessage(
          "The matched address returned invalid coordinates. Place the pin manually on the map.",
        );
        return;
      }

      if (options?.updateFormAddress) {
        setForm((current) => ({
          ...current,
          address: resolvedAddress,
        }));
      }

      const nextLookupQuery = buildAddressLookupQuery(
        options?.updateFormAddress ? resolvedAddress : form.address,
        form.stateRegion,
        form.country,
      );

      setLocation({
        coordinates: normalizedMatchCoordinates,
        source: "address",
        resolvedAddress,
      });
      setIsLocationConfirmed(false);
      setLastResolvedLocationQuery(nextLookupQuery);
      setLocationStatus("ready");
      setLocationMessage(message);
      logMapEvent("store-signup", "Address match applied", {
        resolvedAddress,
        coordinates: normalizedMatchCoordinates,
      });
      setAddressSuggestions([]);
      setAddressSearchState("idle");
      setAddressSearchErrorMessage("");
      setIsAddressDropdownOpen(false);
      setActiveSuggestionIndex(-1);
      setErrors((current) => {
        const next = { ...current };
        delete next.address;
        delete next.location;
        return next;
      });
      setNotice(null);
    },
    [form.address, form.country, form.stateRegion],
  );

  const handleImageFileChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setErrors((current) => ({
        ...current,
        imageUrl: "Choose a JPG, PNG, or WEBP image",
      }));
      event.target.value = "";
      return;
    }

    if (file.size > MAX_STORE_IMAGE_SIZE_BYTES) {
      setErrors((current) => ({
        ...current,
        imageUrl: "Image is too large. Choose one under 12MB",
      }));
      event.target.value = "";
      return;
    }

    try {
      const optimizedImage = await optimizeStoreImage(file);

      setForm((current) => ({
        ...current,
        imageUrl: optimizedImage,
      }));
      setSelectedImageName(file.name);
      setErrors((current) => {
        const next = { ...current };
        delete next.imageUrl;
        return next;
      });
      setNotice(null);
    } catch {
      setErrors((current) => ({
        ...current,
        imageUrl: "We couldn't load that image. Try another photo.",
      }));
      event.target.value = "";
      setSelectedImageName("");
    }
  }, []);

  const clearSelectedImage = useCallback(() => {
    setFieldValue("imageUrl", "");
    setSelectedImageName("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [setFieldValue]);

  useEffect(() => {
    const trimmedAddress = addressLookupQuery;

    if (
      location.source === "address" &&
      lastResolvedLocationQuery &&
      trimmedAddress &&
      trimmedAddress !== lastResolvedLocationQuery
    ) {
      setLocation({
        coordinates: null,
        source: null,
        resolvedAddress: "",
      });
      setLocationStatus("idle");
      setLocationMessage(
        "Address changed. We’ll rematch the pin when you continue, or you can place it manually on the map.",
      );
    }
  }, [addressLookupQuery, lastResolvedLocationQuery, location.source]);

  useEffect(() => {
    const trimmedAddress = addressLookupQuery;
    const rawAddress = form.address.trim();
    const autocompleteQuery = buildAddressLookupQuery(
      form.address,
      form.stateRegion,
      form.country,
    );

    if (step !== 1) {
      addressAutocompleteRequestIdRef.current += 1;
      setAddressSuggestions([]);
      setIsAddressSearching(false);
      setAddressSearchState("idle");
      setAddressSearchErrorMessage("");
      setActiveSuggestionIndex(-1);
      return;
    }

    if (
      !mapboxToken ||
      rawAddress.length < 3 ||
      trimmedAddress === lastResolvedLocationQuery
    ) {
      addressAutocompleteRequestIdRef.current += 1;
      setAddressSuggestions([]);
      setIsAddressSearching(false);
      if (!mapboxToken && rawAddress.length >= 3) {
        setAddressSearchState("error");
        setAddressSearchErrorMessage(
          "Address search is unavailable right now. Please try again later.",
        );
      } else {
        setAddressSearchState("idle");
        setAddressSearchErrorMessage("");
      }
      setActiveSuggestionIndex(-1);
      return;
    }

    let isCancelled = false;
    const requestId = addressAutocompleteRequestIdRef.current + 1;
    addressAutocompleteRequestIdRef.current = requestId;
    const proximity = location.coordinates;
    const url = getMapboxAutocompleteUrl({
      query: autocompleteQuery,
      accessToken: mapboxToken,
      proximity,
    });

    const timeoutId = window.setTimeout(async () => {
      setIsAddressSearching(true);
      setAddressSearchState("loading");
      setAddressSearchErrorMessage("");

      try {
        console.debug("Store address autocomplete request", {
          provider: "mapbox",
          query: rawAddress,
          requestInput: autocompleteQuery,
          url,
          proximity,
          requestId,
        });

        const suggestions = await fetchMapboxPlaceSuggestions({
          accessToken: mapboxToken,
          query: autocompleteQuery,
          proximity,
        });

        if (isCancelled || requestId !== addressAutocompleteRequestIdRef.current) {
          return;
        }

        const seen = new Set<string>();
        const nextSuggestions = suggestions
          .map((suggestion) => {
            const uniqueKey = suggestion.id || suggestion.label;

            if (seen.has(uniqueKey)) {
              return null;
            }

            seen.add(uniqueKey);
            return suggestion;
          })
          .filter(
            (suggestion): suggestion is AddressSuggestion => Boolean(suggestion),
          )
          .slice(0, 5);

        console.debug("Store address autocomplete response", {
          provider: "mapbox",
          query: rawAddress,
          requestInput: autocompleteQuery,
          url,
          results: nextSuggestions.length,
          sample: nextSuggestions.slice(0, 3).map((suggestion) => suggestion.label),
        });

        setAddressSuggestions(nextSuggestions);
        setAddressSearchState(nextSuggestions.length > 0 ? "ready" : "empty");
        setAddressSearchErrorMessage("");
        setActiveSuggestionIndex(nextSuggestions.length > 0 ? 0 : -1);
      } catch (error) {
        if (isCancelled || isAbortLikeError(error)) {
          return;
        }

        const errorMessage =
          error instanceof Error
            ? error.message
            : "We couldn’t load address suggestions right now.";
        const requestDetails = getMapboxRequestDetails(error);

        if (requestDetails) {
          console.error("Store address autocomplete non-OK response", {
            query: rawAddress,
            requestInput: autocompleteQuery,
            url: requestDetails.url,
            status: requestDetails.status,
            statusText: requestDetails.statusText,
            body: requestDetails.body,
          });
        }

        console.error(`Store address autocomplete failed: ${errorMessage}`, {
          provider: "mapbox",
          query: rawAddress,
          requestInput: autocompleteQuery,
          url: requestDetails?.url || url,
          message: errorMessage,
          error,
        });
        setAddressSuggestions([]);
        setAddressSearchState("error");
        setAddressSearchErrorMessage(
          errorMessage || "We couldn’t load address suggestions. Try a clearer address.",
        );
        setActiveSuggestionIndex(-1);
      } finally {
        if (!isCancelled) {
          setIsAddressSearching(false);
        }
      }
    }, ADDRESS_SEARCH_DEBOUNCE_MS);

    return () => {
      isCancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [
    addressLookupQuery,
    form.address,
    form.country,
    form.stateRegion,
    lastResolvedLocationQuery,
    location.coordinates,
    mapboxToken,
    step,
  ]);

  const reverseGeocode = useCallback(
    async (coordinates: Coordinates) => {
      if (!mapboxToken) {
        return "";
      }

      try {
        const result = await reverseGeocodeMapboxCoordinates({
          accessToken: mapboxToken,
          coordinates,
        });

        console.debug("Store reverse geocoding response", {
          provider: "mapbox",
          coordinates,
          url: result.url,
          address: result.formattedAddress,
        });

        return result.formattedAddress;
      } catch (error) {
        const requestDetails = getMapboxRequestDetails(error);

        if (requestDetails) {
          console.error("Store reverse geocoding non-OK response", {
            coordinates,
            url: requestDetails.url,
            status: requestDetails.status,
            statusText: requestDetails.statusText,
            body: requestDetails.body,
          });
        }

        console.error("Store reverse geocoding failed", {
          provider: "mapbox",
          coordinates,
          url: requestDetails?.url,
          message: error instanceof Error ? error.message : String(error),
          error,
        });
        return "";
      }
    },
    [mapboxToken],
  );

  const geocodeAddress = useCallback(
    async (addressInput?: string) => {
      const rawAddress = (addressInput ?? form.address).trim();
      const lookupQuery = buildAddressLookupQuery(
        addressInput ?? form.address,
        form.stateRegion,
        form.country,
      );

      if (!rawAddress) {
        setErrors((current) => ({
          ...current,
          address: "Store address is required",
        }));
        setLocationStatus("error");
        setLocationMessage("Enter a valid store address or place the pin manually on the map.");
        return false;
      }

      if (!mapboxToken) {
        setLocationStatus("error");
        setLocationMessage(
          "Address search is unavailable right now. Place the pin manually on the map or use current location.",
        );
        logMapEvent(
          "store-signup",
          "Address geocoding skipped because the Mapbox token is missing",
          undefined,
          "warn",
        );
        return false;
      }

      setLocationStatus("loading");
      setLocationMessage("Finding the address on the map...");

      try {
        const proximity = location.coordinates;
        console.debug("Store address geocoding request", {
          provider: "mapbox",
          query: rawAddress,
          requestInput: lookupQuery,
          proximity,
        });

        const match = await geocodeMapboxAddress({
          accessToken: mapboxToken,
          query: lookupQuery,
          proximity,
        });

        console.debug("Store address geocoding response", {
          provider: "mapbox",
          query: rawAddress,
          requestInput: lookupQuery,
          url: match?.url,
          results: match ? match.resultCount : 0,
          sample: match ? [match.formattedAddress] : [],
        });

        if (!match) {
          throw new Error("No address match");
        }

        applyAddressMatch(
          match.formattedAddress || rawAddress,
          match.coordinates,
          "Pin matched from the address. Drag or tap the map to fine-tune it.",
          { updateFormAddress: true },
        );
        return true;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "We couldn’t match that address yet.";
        const requestDetails = getMapboxRequestDetails(error);

        if (requestDetails) {
          console.error("Store address geocoding non-OK response", {
            query: rawAddress,
            requestInput: lookupQuery,
            url: requestDetails.url,
            status: requestDetails.status,
            statusText: requestDetails.statusText,
            body: requestDetails.body,
          });
        }

        console.error(`Store address geocoding failed: ${errorMessage}`, {
          provider: "mapbox",
          query: rawAddress,
          requestInput: lookupQuery,
          url: requestDetails?.url,
          message: errorMessage,
          error,
        });
        setLocationStatus("error");
        setLocationMessage(
          "We couldn’t match that address yet. Try a clearer address, use current location, or place the pin manually on the map.",
        );
        setErrors((current) => ({
          ...current,
          location: "We couldn’t detect the store pin from this address yet",
        }));
        return false;
      }
    },
    [applyAddressMatch, form.address, form.country, form.stateRegion, location.coordinates, mapboxToken],
  );

  const selectAddressSuggestion = useCallback(
    async (suggestion: AddressSuggestion) => {
      setAddressSearchErrorMessage("");

      try {
        const coordinates =
          suggestion.coordinates ||
          (await geocodeMapboxAddress({
            accessToken: mapboxToken,
            query: suggestion.placeName,
            proximity: location.coordinates,
          }))?.coordinates ||
          null;

        if (!coordinates) {
          throw new Error("Selected address did not include coordinates.");
        }

        console.debug("Store address selection response", {
          provider: "mapbox",
          suggestionId: suggestion.id,
          label: suggestion.label,
          placeName: suggestion.placeName,
          coordinates,
        });

        applyAddressMatch(
          suggestion.placeName,
          coordinates,
          "Address selected. You can still refine the pin in the next step.",
          { updateFormAddress: true },
        );
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : "We couldn’t load the selected address details right now.";

        console.error(`Store address selection failed: ${errorMessage}`, {
          provider: "mapbox",
          suggestionId: suggestion.id,
          label: suggestion.label,
          message: errorMessage,
          error,
        });
        setAddressSearchState("error");
        setAddressSearchErrorMessage(
          errorMessage || "We couldn’t use that address suggestion. Try another result.",
        );
      }
    },
    [applyAddressMatch, location.coordinates, mapboxToken],
  );

  const handleAddressInputBlur = useCallback(() => {
    setIsAddressInputFocused(false);

    if (addressBlurTimeoutRef.current) {
      window.clearTimeout(addressBlurTimeoutRef.current);
    }

    addressBlurTimeoutRef.current = window.setTimeout(() => {
      setIsAddressDropdownOpen(false);
      setActiveSuggestionIndex(-1);
    }, 120);
  }, []);

  const handleAddressInputFocus = useCallback(() => {
    setIsAddressInputFocused(true);

    if (addressBlurTimeoutRef.current) {
      window.clearTimeout(addressBlurTimeoutRef.current);
      addressBlurTimeoutRef.current = null;
    }

    if (
      isAddressSearching ||
      addressSuggestions.length > 0 ||
      addressSearchState === "empty" ||
      addressSearchState === "error"
    ) {
      setIsAddressDropdownOpen(true);
    }
  }, [addressSearchState, addressSuggestions.length, isAddressSearching]);

  const handleAddressInputKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (!isAddressDropdownOpen || addressSuggestions.length === 0) {
        if (event.key === "Escape") {
          setIsAddressDropdownOpen(false);
          setActiveSuggestionIndex(-1);
        }
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveSuggestionIndex((current) =>
          current < addressSuggestions.length - 1 ? current + 1 : 0,
        );
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveSuggestionIndex((current) =>
          current > 0 ? current - 1 : addressSuggestions.length - 1,
        );
        return;
      }

      if (event.key === "Enter" && activeSuggestionIndex >= 0) {
        event.preventDefault();
        void selectAddressSuggestion(addressSuggestions[activeSuggestionIndex]);
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setIsAddressDropdownOpen(false);
        setActiveSuggestionIndex(-1);
      }
    },
    [activeSuggestionIndex, addressSuggestions, isAddressDropdownOpen, selectAddressSuggestion],
  );

  useEffect(() => {
    return () => {
      if (addressBlurTimeoutRef.current) {
        window.clearTimeout(addressBlurTimeoutRef.current);
      }
    };
  }, []);

  const handleUseCurrentLocation = useCallback(async () => {
    setIsUsingCurrentLocation(true);
    setLocationStatus("loading");
    setLocationMessage("Detecting your current location...");

    logMapEvent("store-signup", "Current location request started");

    const result = await requestCurrentBrowserLocation();

    if (result.coordinates) {
      const reverseAddress = await reverseGeocode(result.coordinates);

      if (reverseAddress) {
        setForm((current) => ({
          ...current,
          address: reverseAddress,
        }));
      }

      setLocation({
        coordinates: result.coordinates,
        source: "current",
        resolvedAddress: reverseAddress || form.address.trim(),
      });
      setIsLocationConfirmed(false);
      setLocationStatus("ready");
      setLocationMessage(
        "Current location captured. Move the pin if needed, then confirm it.",
      );
      setErrors((current) => {
        const next = { ...current };
        delete next.location;
        delete next.address;
        return next;
      });
      logMapEvent("store-signup", "Current location request succeeded", {
        coordinates: result.coordinates,
        permission: result.permission,
      });
      setIsUsingCurrentLocation(false);
      return;
    }

    setLocationStatus("error");
    setLocationMessage(
      result.permission === "denied"
        ? "Location permission was denied. Place the pin manually on the map or retry after enabling access."
        : result.error || "We couldn’t access your current location.",
    );
    setErrors((current) => ({
      ...current,
      location:
        result.permission === "denied"
          ? "Location permission is denied. Place the pin manually or allow access and retry."
          : "Allow location access or continue with address matching",
    }));
    logMapEvent(
      "store-signup",
      "Current location request failed",
      {
        permission: result.permission,
        error: result.error,
      },
      "warn",
    );
    setIsUsingCurrentLocation(false);
  }, [form.address, reverseGeocode]);

  const handleMapChange = useCallback((coordinates: Coordinates) => {
    const normalizedMapCoordinates = normalizeCoordinates(coordinates);

    if (!normalizedMapCoordinates) {
      logMapEvent(
        "store-signup",
        "Map interaction returned invalid coordinates",
        { coordinates },
        "warn",
      );
      return;
    }

    setLocation((current) => ({
      coordinates: normalizedMapCoordinates,
      source: "manual",
      resolvedAddress: current.resolvedAddress || form.address.trim(),
    }));
    setIsLocationConfirmed(false);
    setLocationStatus("ready");
    setLocationMessage("Pin adjusted. Confirm this exact location to save the store.");
    logMapEvent("store-signup", "Map pin updated", {
      coordinates: normalizedMapCoordinates,
    });
    setErrors((current) => {
      const next = { ...current };
      delete next.location;
      return next;
    });
  }, [form.address]);

  const handleConfirmLocation = useCallback(() => {
    if (!location.coordinates) {
      setErrors((current) => ({
        ...current,
        location: "Set the store pin before confirming the location",
      }));
      setLocationStatus("error");
      setLocationMessage("Place the pin on the map before confirming the location.");
      logMapEvent(
        "store-signup",
        "Location confirmation blocked because coordinates are missing",
        undefined,
        "warn",
      );
      return;
    }

    setIsLocationConfirmed(true);
    setLocationStatus("ready");
    setLocationMessage("Location confirmed. This exact pin will be used for the store.");
    logMapEvent("store-signup", "Location confirmed", {
      coordinates: location.coordinates,
      resolvedAddress: location.resolvedAddress || form.address.trim(),
    });
    setErrors((current) => {
      const next = { ...current };
      delete next.location;
      return next;
    });
  }, [form.address, location.coordinates, location.resolvedAddress]);

  const validateStep = useCallback(
    (stepIndex: StepIndex) => {
      const nextErrors: FieldErrors = {};

      if (stepIndex === 0) {
        const stepFields: Array<keyof FormState> = [
          "fullName",
          "email",
          "password",
          "confirmPassword",
          "ownerPhone",
        ];
        stepFields.forEach((field) => {
          const error = getFieldValidationError(field, form);
          if (error) {
            nextErrors[field] = error;
          }
        });
      }

      if (stepIndex === 1) {
        const stepFields: Array<keyof FormState> = [
          "storeName",
          "category",
          "storePhone",
          "storeDescription",
          "country",
          "stateRegion",
          "address",
        ];
        stepFields.forEach((field) => {
          const error = getFieldValidationError(field, form);
          if (error) {
            nextErrors[field] = error;
          }
        });
      }

      if (stepIndex === 2) {
        if (!location.coordinates) {
          nextErrors.location = "Set the store pin before confirming the location";
        } else if (!isLocationConfirmed) {
          nextErrors.location = "Confirm Location before creating the store account";
        }
      }

      setErrors(nextErrors);
      return Object.keys(nextErrors).length === 0;
    },
    [form, isLocationConfirmed, location.coordinates],
  );

  const handleNext = useCallback(async () => {
    setNotice(null);

    if (step === 0) {
      if (!validateStep(0)) return;
      setStep(1);
      return;
    }

    if (step === 1) {
      if (!validateStep(1)) return;
      setStep(2);

      if (addressLookupQuery && (!location.coordinates || lastResolvedLocationQuery !== addressLookupQuery)) {
        await geocodeAddress(form.address);
      }
    }
  }, [
    addressLookupQuery,
    form.address,
    geocodeAddress,
    lastResolvedLocationQuery,
    location.coordinates,
    step,
    validateStep,
  ]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) {
      return;
    }

    setNotice(null);
    logOwnerSignupStep("signup start", {
      email: form.email.trim().toLowerCase(),
      hasCoordinates: Boolean(location.coordinates),
      isLocationConfirmed,
    });

    if (!validateStep(2)) {
      logOwnerSignupStep("validation failed", {
        reason: "step 3 validation failed",
      });
      return;
    }

    if (!location.coordinates) {
      logOwnerSignupStep("validation failed", {
        reason: "missing coordinates",
      });
      return;
    }

    setIsSubmitting(true);
    logOwnerSignupStep("validation passed", {
      coordinates: location.coordinates,
      resolvedAddress: location.resolvedAddress || form.address.trim(),
    });

    try {
      const requestBody = {
        owner: {
          full_name: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
          phone_number: form.ownerPhone.trim(),
        },
        store: {
          store_name: form.storeName.trim(),
          category: form.category.trim(),
          phone_number: form.storePhone.trim(),
          description: form.storeDescription.trim(),
          image_url: form.imageUrl.trim() || null,
          header_images: form.imageUrl.trim()
            ? [form.imageUrl.trim(), null, null]
            : [null, null, null],
          address: location.resolvedAddress || form.address.trim(),
          country: form.country.trim(),
          state: form.stateRegion.trim(),
          latitude: location.coordinates.lat,
          longitude: location.coordinates.lng,
        },
      };

      logOwnerSignupStep("creating auth account", {
        endpoint: "/auth/register-owner",
      });
      logDevStart("store-mode", "owner signup request", {
        requestUrl: `${apiBase}/auth/register-owner`,
        bodySummary: {
          address: location.resolvedAddress || form.address.trim(),
          category: form.category.trim(),
          hasCoordinates: Boolean(location.coordinates),
          hasImageUrl: Boolean(form.imageUrl.trim()),
          ownerEmail: form.email.trim().toLowerCase(),
          storeName: form.storeName.trim(),
        },
      });

      const result = await apiRequest<{
        meta?: {
          completedSteps?: string[];
          usedExistingUser?: boolean;
        };
        message?: string;
        store?: {
          id?: number | string;
          latitude?: number | string | null;
          longitude?: number | string | null;
        };
        token?: string;
        user?: Record<string, unknown>;
      }>("/auth/register-owner", {
        body: JSON.stringify(requestBody),
        headers: buildJsonHeaders(),
        method: "POST",
        requestKind: "auth",
      });

      const data = result.success ? result.data : undefined;
      const responseSummary = buildOwnerSignupResponseSummary(result.success ? result.data : null);

      logOwnerSignupStep("auth account response received", {
        apiBase,
        status: result.status,
      });
      logDevInfo("store-mode", "owner signup response", {
        requestUrl: result.url,
        responseBodySummary: responseSummary,
        status: result.status,
        success: result.success,
      });

      if (result.status === 409 && data?.store?.id) {
        const token =
          data && typeof data === "object" && typeof data.token === "string"
            ? data.token
            : null;
        const user =
          data && typeof data === "object" && data.user && typeof data.user === "object"
            ? data.user
            : null;

        if (token && user) {
          storeStoredSession(token, {
            ...user,
            isStoreOwner: true,
            primary_store_id: data.store.id,
          });
        }

        setNotice({
          type: "success",
          text: AUTH_MESSAGES.signup.emailExists,
        });
        logDevSuccess("store-mode", "owner signup request", {
          requestUrl: result.url,
          responseBodySummary: responseSummary,
          status: result.status,
        });
        logOwnerSignupStep("redirecting", {
          destination: `/store/${data.store.id}`,
          storeId: data.store.id,
        });

        startTransition(() => {
          router.replace(`/store/${data.store?.id}`);
        });
        return;
      }

      if (!result.success) {
        logDevFailure("store-mode", "owner signup request", result.error, {
          requestUrl: result.url,
          responseBodySummary: responseSummary,
          status: result.status,
        });
        logOwnerSignupStep("signup failed", {
          apiBase,
          message: result.error,
          status: result.status,
        });
        setNotice({
          type: "error",
          text: getAuthRequestMessage({
            flow: "signup",
            errorDetails: result.errorDetails,
            status: result.status,
          }),
        });
        return;
      }

      logOwnerSignupStep("auth account created", {
        apiBase,
        userId:
          data?.user && typeof data.user === "object" && "id" in data.user
            ? data.user.id
            : null,
      });
      if (data && typeof data === "object" && "meta" in data) {
        const completedSteps =
          data.meta &&
          typeof data.meta === "object" &&
          "completedSteps" in data.meta &&
          Array.isArray(data.meta.completedSteps)
            ? data.meta.completedSteps
            : [];

        logOwnerSignupStep("backend completed steps", {
          completedSteps,
        });
      }
      logOwnerSignupStep("creating user profile");
      logOwnerSignupStep("user profile created");
      logOwnerSignupStep("assigning role", {
        role: "store_owner",
      });
      logOwnerSignupStep("role assigned", {
        role: "store_owner",
      });
      logOwnerSignupStep("saving store data");
      logOwnerSignupStep("store data saved", {
        storeId: data?.store?.id ?? null,
      });

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(STORE_SIGNUP_DRAFT_KEY);
      }

      const token =
        data && typeof data === "object" && typeof data.token === "string"
          ? data.token
          : null;
      const user =
        data && typeof data === "object" && data.user && typeof data.user === "object"
          ? data.user
          : null;

      if (!token || !user) {
        const error = new Error(
          "Account was created, but the signup response was incomplete.",
        );
        logOwnerSignupError("signup response incomplete", error, {
          apiBase,
          hasToken: Boolean(token),
          hasUser: Boolean(user),
        });
        setNotice({
          type: "error",
          text: AUTH_MESSAGES.signup.failed,
        });
        return;
      }

      storeStoredSession(token, {
        ...user,
        isStoreOwner: true,
        primary_store_id: data?.store?.id ?? null,
      });

      setNotice({
        type: "success",
        text: AUTH_MESSAGES.signup.success,
      });
      logDevSuccess("store-mode", "owner signup request", {
        requestUrl: result.url,
        responseBodySummary: responseSummary,
        status: result.status,
      });
      logOwnerSignupStep("redirecting", {
        storeId: data?.store?.id,
        destination: "home map",
      });

      startTransition(() => {
        const storeId = data?.store?.id;
        const storeLat = data?.store?.latitude;
        const storeLng = data?.store?.longitude;
        const params = new URLSearchParams();

        if (storeId !== undefined && storeId !== null) {
          params.set("focusStore", String(storeId));
        }

        if (storeLat !== undefined && storeLat !== null) {
          params.set("lat", String(storeLat));
        }

        if (storeLng !== undefined && storeLng !== null) {
          params.set("lng", String(storeLng));
        }

        const destination = params.toString() ? `/?${params.toString()}` : "/";
        router.replace(destination);
      });
    } catch (error) {
      logOwnerSignupError("signup failed", error, {
        email: form.email.trim().toLowerCase(),
      });
      setNotice({
        type: "error",
        text: AUTH_MESSAGES.signup.failed,
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [apiBase, form, isLocationConfirmed, isSubmitting, location, router, validateStep]);

  const handleSettings = useCallback(() => {
    setIsNavOpen(false);
    router.push(profileHref === "/profile" ? "/profile?view=settings" : "/login");
  }, [profileHref, router]);

  return (
    <main className="min-h-svh bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_32%),linear-gradient(180deg,_#020617_0%,_#020617_50%,_#000000_100%)] text-slate-100">
      <SideNavigationDrawer
        isOpen={isNavOpen}
        profileHref={profileHref}
        isAuthenticated={authState.isAuthenticated}
        isStoreOwner={authState.isStoreOwner}
        onClose={() => setIsNavOpen(false)}
        onSettings={handleSettings}
      />

      <div className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6 lg:grid lg:grid-cols-[0.88fr_1.12fr] lg:items-start lg:gap-8 lg:px-8 lg:py-8">
        <aside className="hidden rounded-[32px] border border-white/10 bg-white/5 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl lg:block">
          <div className="space-y-6">
            <div className="space-y-3">
              <span className="inline-flex rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-blue-100">
                Neara Owner Setup
              </span>
              <h1 className="text-4xl font-semibold tracking-tight text-white">
                Register your store with address-first location handling.
              </h1>
              <p className="max-w-lg text-sm leading-6 text-slate-300">
                Owners enter a normal storefront address, confirm the map pin, and Neara
                stores the exact coordinates automatically.
              </p>
            </div>

            <div className="grid gap-3">
              {STEP_META.map((item, index) => {
                const isActive = index === step;
                const isDone = index < step;

                return (
                  <div
                    key={item.title}
                    className={[
                      "rounded-3xl border px-4 py-4 transition duration-300",
                      isActive
                        ? "border-blue-400/40 bg-blue-500/10 shadow-[0_18px_40px_rgba(37,99,235,0.2)]"
                        : isDone
                          ? "border-emerald-400/20 bg-emerald-500/10"
                          : "border-white/8 bg-slate-950/60",
                    ].join(" ")}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={[
                          "mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold",
                          isActive
                            ? "bg-blue-500 text-white"
                            : isDone
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-white/10 text-slate-300",
                        ].join(" ")}
                      >
                        {index + 1}
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-white">{item.title}</p>
                        <p className="text-sm text-slate-400">{item.description}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-[28px] border border-white/10 bg-slate-950/70 p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-white">Flow snapshot</p>
                <span className="text-xs uppercase tracking-[0.18em] text-slate-500">
                  Auto-saved fields
                </span>
              </div>
              <div className="mt-4 grid gap-3">
                {fieldSummary.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-white/5 bg-white/[0.03] px-3 py-3"
                  >
                    <span className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      {item.label}
                    </span>
                    <span className="truncate text-sm text-slate-200">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <section className="fade-slide-card rounded-[32px] border border-white/10 bg-slate-950/78 shadow-[0_35px_90px_rgba(0,0,0,0.4)] backdrop-blur-2xl">
          <div className="border-b border-white/8 px-5 pb-5 pt-5 sm:px-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {activeStep.eyebrow}
                </span>
                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {activeStep.title}
                </h1>
                <p className="max-w-xl text-sm leading-6 text-slate-400">
                  {activeStep.description}
                </p>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              {STEP_META.map((item, index) => (
                <div
                  key={item.title}
                  className={[
                    "h-1.5 flex-1 rounded-full transition-all duration-300",
                    index <= step ? "bg-blue-500" : "bg-white/10",
                  ].join(" ")}
                />
              ))}
            </div>
          </div>

          <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
            {notice ? (
              <InlineNotice
                tone={notice.type === "success" ? "success" : "error"}
                className="mt-0 rounded-2xl px-4 py-3"
              >
                {notice.text}
              </InlineNotice>
            ) : null}

            {step === 0 ? (
              <div className="grid gap-4">
                <div>
                  <TextField
                    id="owner-full-name"
                    label="Full name"
                    value={form.fullName}
                    onChange={(value) => setFieldValue("fullName", value)}
                    onBlur={() => handleFieldBlur("fullName")}
                    placeholder="Jane Okafor"
                    autoComplete="name"
                    shellClassName={inputClass(Boolean(errors.fullName))}
                  />
                  {errors.fullName ? (
                    <p className="mt-2 text-sm text-rose-300">{errors.fullName}</p>
                  ) : null}
                </div>

                <div>
                  <TextField
                    id="owner-email"
                    label="Email"
                    type="email"
                    value={form.email}
                    onChange={(value) => setFieldValue("email", value)}
                    onBlur={() => handleFieldBlur("email")}
                    placeholder="owner@store.com"
                    autoComplete="email"
                    inputMode="email"
                    shellClassName={inputClass(Boolean(errors.email))}
                  />
                  {errors.email ? (
                    <p className="mt-2 text-sm text-rose-300">{errors.email}</p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <TextField
                      id="owner-password"
                      label="Password"
                      type="password"
                      value={form.password}
                      onChange={(value) => setFieldValue("password", value)}
                      onBlur={() => handleFieldBlur("password")}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      shellClassName={inputClass(Boolean(errors.password))}
                    />
                    {errors.password ? (
                      <p className="mt-2 text-sm text-rose-300">{errors.password}</p>
                    ) : null}
                  </div>

                  <div>
                    <TextField
                      id="owner-confirm-password"
                      label="Confirm password"
                      type="password"
                      value={form.confirmPassword}
                      onChange={(value) => setFieldValue("confirmPassword", value)}
                      onBlur={() => handleFieldBlur("confirmPassword")}
                      placeholder="Repeat password"
                      autoComplete="new-password"
                      shellClassName={inputClass(Boolean(errors.confirmPassword))}
                    />
                    {errors.confirmPassword ? (
                      <p className="mt-2 text-sm text-rose-300">
                        {errors.confirmPassword}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <TextField
                    id="owner-phone"
                    label="Phone number"
                    type="tel"
                    value={form.ownerPhone}
                    onChange={(value) => setFieldValue("ownerPhone", value)}
                    onBlur={() => handleFieldBlur("ownerPhone")}
                    placeholder="+234 800 000 0000"
                    autoComplete="tel"
                    inputMode="tel"
                    shellClassName={inputClass(Boolean(errors.ownerPhone))}
                  />
                  {errors.ownerPhone ? (
                    <p className="mt-2 text-sm text-rose-300">{errors.ownerPhone}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="grid gap-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-200">
                    Store name
                  </label>
                  <input
                    type="text"
                    value={form.storeName}
                    onChange={(event) => setFieldValue("storeName", event.target.value)}
                    onBlur={() => handleFieldBlur("storeName")}
                    className={inputClass(Boolean(errors.storeName))}
                    placeholder="Neara Fresh Mart"
                  />
                  {errors.storeName ? (
                    <p className="mt-2 text-sm text-rose-300">{errors.storeName}</p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      Store category
                    </label>
                    <select
                      value={categorySelectValue}
                      onChange={(event) => {
                        const nextValue = event.target.value;

                        if (nextValue === CUSTOM_CATEGORY_VALUE) {
                          setFieldValue(
                            "category",
                            CATEGORY_OPTIONS.includes(form.category) ? "" : form.category,
                          );
                          return;
                        }

                        setFieldValue("category", nextValue);
                      }}
                      onBlur={() => handleFieldBlur("category")}
                      className={inputClass(Boolean(errors.category))}
                    >
                      {CATEGORY_OPTIONS.map((option) => (
                        <option key={option} value={option} className="bg-slate-950">
                          {option}
                        </option>
                      ))}
                      <option value={CUSTOM_CATEGORY_VALUE} className="bg-slate-950">
                        Other
                      </option>
                    </select>
                    {isCustomCategory ? (
                      <div className="mt-3">
                        <input
                          type="text"
                          value={form.category}
                          onChange={(event) => setFieldValue("category", event.target.value)}
                          onBlur={() => handleFieldBlur("category")}
                          className={inputClass(Boolean(errors.category))}
                          placeholder="Enter your store category"
                        />
                        <p className="mt-2 text-sm text-slate-500">
                          Add the category that best matches your store.
                        </p>
                      </div>
                    ) : null}
                    {errors.category ? (
                      <p className="mt-2 text-sm text-rose-300">{errors.category}</p>
                    ) : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      Store phone number
                    </label>
                    <input
                      type="tel"
                      value={form.storePhone}
                      onChange={(event) => setFieldValue("storePhone", event.target.value)}
                      onBlur={() => handleFieldBlur("storePhone")}
                      className={inputClass(Boolean(errors.storePhone))}
                      placeholder="+234 800 123 4567"
                    />
                    {errors.storePhone ? (
                      <p className="mt-2 text-sm text-rose-300">{errors.storePhone}</p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-200">
                    Store description
                  </label>
                  <textarea
                    value={form.storeDescription}
                    onChange={(event) =>
                      setFieldValue("storeDescription", event.target.value)
                    }
                    onBlur={() => handleFieldBlur("storeDescription")}
                    className={`${inputClass(Boolean(errors.storeDescription))} min-h-[120px] resize-none`}
                    placeholder="What should customers know about the store, your inventory, or your specialty?"
                  />
                  {errors.storeDescription ? (
                    <p className="mt-2 text-sm text-rose-300">
                      {errors.storeDescription}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      Country
                    </label>
                    <input
                      type="text"
                      value={form.country}
                      onChange={(event) => setFieldValue("country", event.target.value)}
                      onBlur={() => handleFieldBlur("country")}
                      className={inputClass(Boolean(errors.country))}
                      placeholder="Nigeria"
                      autoComplete="country-name"
                    />
                    {errors.country ? (
                      <p className="mt-2 text-sm text-rose-300">{errors.country}</p>
                    ) : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      State
                    </label>
                    <input
                      type="text"
                      value={form.stateRegion}
                      onChange={(event) => setFieldValue("stateRegion", event.target.value)}
                      onBlur={() => handleFieldBlur("stateRegion")}
                      className={inputClass(Boolean(errors.stateRegion))}
                      placeholder="Lagos"
                      autoComplete="address-level1"
                    />
                    {errors.stateRegion ? (
                      <p className="mt-2 text-sm text-rose-300">{errors.stateRegion}</p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-[0.88fr_1.12fr]">
                  <div className="rounded-[28px] border border-dashed border-white/10 bg-white/[0.03] p-4">
                    <p className="text-sm font-medium text-slate-200">Store image</p>
                    <div className="mt-4 flex h-28 items-center justify-center rounded-3xl border border-white/10 bg-slate-900/70">
                      {form.imageUrl.trim() ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={form.imageUrl}
                          alt="Store image preview"
                          className="h-full w-full rounded-3xl object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/15 text-2xl font-semibold text-blue-100">
                          {form.storeName.trim().slice(0, 1).toUpperCase() || "N"}
                        </div>
                      )}
                    </div>
                    <p className="mt-3 text-xs leading-5 text-slate-500">
                      Optional for now. Add a photo from your phone gallery or paste an
                      image link.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-200">
                        Add store image
                      </label>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(event) => void handleImageFileChange(event)}
                        className="sr-only"
                      />

                      <div className="flex flex-wrap gap-3">
                        <Button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          variant="accent"
                          className="rounded-full px-4"
                        >
                          Choose from gallery
                        </Button>

                        {form.imageUrl.trim() ? (
                          <Button
                            type="button"
                            onClick={clearSelectedImage}
                            variant="secondary"
                            className="rounded-full px-4"
                          >
                            Remove image
                          </Button>
                        ) : null}
                      </div>

                      <p className="mt-2 text-sm text-slate-500">
                        On mobile, this opens your photo gallery or file picker.
                      </p>
                      {selectedImageName ? (
                        <p className="mt-2 text-sm text-slate-300">
                          Selected: {selectedImageName}
                        </p>
                      ) : null}
                    </div>

                    {errors.imageUrl ? (
                      <p className="text-sm text-rose-300">{errors.imageUrl}</p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-200">
                    Store address
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={form.address}
                      onChange={(event) => {
                        setFieldValue("address", event.target.value);
                        setIsAddressDropdownOpen(true);
                      }}
                      onFocus={handleAddressInputFocus}
                      onBlur={() => {
                        handleFieldBlur("address");
                        handleAddressInputBlur();
                      }}
                      onKeyDown={handleAddressInputKeyDown}
                      className={inputClass(Boolean(errors.address))}
                      placeholder="16 Admiralty Way, Lekki Phase 1, Lagos"
                      autoComplete="street-address"
                      role="combobox"
                      aria-expanded={isAddressDropdownOpen}
                      aria-autocomplete="list"
                      aria-controls="store-address-suggestions"
                    />

                    {isAddressDropdownOpen &&
                    (isAddressSearching ||
                      addressSuggestions.length > 0 ||
                      addressSearchState === "empty" ||
                      addressSearchState === "error") ? (
                      <div
                        id="store-address-suggestions"
                        className="absolute left-0 right-0 top-[calc(100%+0.6rem)] z-20 overflow-hidden rounded-[24px] border border-white/10 bg-slate-950/95 shadow-[0_28px_70px_rgba(0,0,0,0.4)] backdrop-blur-xl"
                      >
                        {isAddressSearching ? (
                          <div className="px-4 py-3 text-sm text-slate-400">
                            Searching nearby places...
                          </div>
                        ) : null}

                        {addressSuggestions.map((suggestion, index) => {
                          const isActive = index === activeSuggestionIndex;

                          return (
                            <button
                              key={suggestion.id}
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
                              onMouseEnter={() => setActiveSuggestionIndex(index)}
                              onClick={() => {
                                void selectAddressSuggestion(suggestion);
                              }}
                              className={[
                                "flex w-full items-start gap-3 border-t border-white/5 px-4 py-3 text-left transition duration-200 first:border-t-0",
                                isActive ? "bg-blue-500/10" : "hover:bg-white/[0.04]",
                              ].join(" ")}
                            >
                              <span
                                className={[
                                  "mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full shadow-[0_0_16px_rgba(59,130,246,0.45)] transition duration-200",
                                  isActive ? "bg-blue-300" : "bg-blue-400",
                                ].join(" ")}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-white">
                                  {suggestion.title}
                                </span>
                                {suggestion.subtitle ? (
                                  <span className="mt-1 block text-sm text-slate-400">
                                    {suggestion.subtitle}
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          );
                        })}

                        {!isAddressSearching && addressSearchState === "empty" ? (
                          <div className="border-t border-white/5 px-4 py-3 text-sm text-slate-400">
                            No results found. Try a street name, landmark, neighborhood, or
                            business name.
                          </div>
                        ) : null}

                        {!isAddressSearching && addressSearchState === "error" ? (
                          <div className="border-t border-white/5 px-4 py-3 text-sm text-rose-200">
                            {addressSearchErrorMessage ||
                              "We couldn&apos;t load address suggestions right now."}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <AddressSearchHelper
                    mode={addressHelperMode}
                    visible={shouldShowAddressHelper}
                  />
                  <p className="mt-2 text-sm text-slate-500">
                    Add country and state first, then start typing to search for places.
                    Neara uses all three fields to make the address match more accurate.
                  </p>
                  {location.source === "address" && location.coordinates ? (
                    <div className="mt-3 rounded-2xl border border-blue-400/20 bg-blue-500/8 px-4 py-3">
                      <p className="text-sm font-medium text-blue-100">Selected place ready</p>
                      <p className="mt-1 text-sm text-slate-300">
                        {location.resolvedAddress || form.address}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Coordinates were saved internally. You can confirm the pin on the
                        map in the next step.
                      </p>
                    </div>
                  ) : null}
                  {errors.address ? (
                    <p className="mt-2 text-sm text-rose-300">{errors.address}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-5">
                <div className="rounded-[28px] border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-white">Confirm Store Location</p>
                      <p className="mt-1 text-sm text-slate-400">
                        Move the pin to the exact location of your store.
                      </p>
                      <p className="mt-2 text-sm text-slate-500">{locationMessage}</p>
                    </div>

                    <span
                      className={[
                        "rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em]",
                        isLocationConfirmed
                          ? "bg-emerald-500/15 text-emerald-100"
                          : locationStatus === "ready"
                          ? "bg-emerald-500/15 text-emerald-200"
                          : locationStatus === "loading"
                            ? "bg-blue-500/15 text-blue-100"
                            : locationStatus === "error"
                              ? "bg-rose-500/15 text-rose-100"
                              : "bg-white/8 text-slate-400",
                      ].join(" ")}
                    >
                      {isLocationConfirmed ? "confirmed" : locationStatus}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 rounded-2xl border border-white/6 bg-slate-950/80 p-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">Store address</span>
                      <span className="max-w-[70%] text-right text-slate-200">
                        {location.resolvedAddress || form.address || "Not set yet"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">Pin source</span>
                      <span className="text-slate-200">
                        {location.source === "current"
                          ? "Current location"
                          : location.source === "manual"
                            ? "Adjusted on map"
                            : location.source === "address"
                              ? "Address geocoding"
                              : "Not confirmed yet"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">Coordinates</span>
                      <span className="text-slate-200">
                        {formatCoordinateSummary(location.coordinates)}
                      </span>
                    </div>
                  </div>

                  {errors.location ? (
                    <p className="mt-3 text-sm text-rose-300">{errors.location}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button
                    type="button"
                    onClick={() => void geocodeAddress()}
                    variant="secondary"
                    className="rounded-full px-4"
                  >
                    Match address again
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleUseCurrentLocation()}
                    variant="accent"
                    className="rounded-full px-4"
                    disabled={isUsingCurrentLocation}
                  >
                    {isUsingCurrentLocation ? "Detecting..." : "Use current location"}
                  </Button>
                </div>

                <LocationConfirmationMap
                  coordinates={location.coordinates}
                  storeName={form.storeName}
                  address={location.resolvedAddress || form.address}
                  onChange={handleMapChange}
                />

                {!location.coordinates ? (
                  <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-400">
                    No coordinates are set yet. Tap anywhere on the map to drop the store pin,
                    or use address matching/current location if you want automatic placement.
                  </div>
                ) : null}

                <p className="text-sm leading-6 text-slate-400">
                  Drag the pin or tap the map if the storefront needs a small adjustment. The
                  saved coordinates stay hidden from owners and customers.
                </p>

                <Button
                  type="button"
                  onClick={handleConfirmLocation}
                  disabled={!location.coordinates || isLocationConfirmed}
                  fullWidth
                  variant={isLocationConfirmed ? "secondary" : "primary"}
                  className={
                    isLocationConfirmed
                      ? "h-12 rounded-2xl border-white/10 bg-white/8 text-slate-300 shadow-none"
                      : "h-12 rounded-2xl shadow-[0_16px_40px_rgba(255,255,255,0.12)]"
                  }
                >
                  {isLocationConfirmed ? "Location Confirmed" : "Confirm Location"}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/8 px-5 py-4 sm:px-6">
            <Button
              type="button"
              onClick={() => {
                if (step === 0) {
                  navigateBackOrFallback(router, "/");
                  return;
                }

                setStep((current) => (current === 2 ? 1 : 0));
              }}
              variant="secondary"
              className="rounded-full px-4"
              disabled={isSubmitting}
            >
              Back
            </Button>

            {step < 2 ? (
              <Button
                type="button"
                onClick={() => void handleNext()}
                variant="accent"
                className="rounded-full px-5 shadow-[0_20px_50px_rgba(37,99,235,0.28)]"
              >
                Continue
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={isSubmitting || !isLocationConfirmed}
                variant="accent"
                className="rounded-full px-5 shadow-[0_20px_50px_rgba(37,99,235,0.28)]"
              >
                {isSubmitting ? "Creating account..." : "Create owner account"}
              </Button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SignupPage() {
  if (isTestModeRouteDisabled("store-signup")) {
    return <TestModeDisabledPage pageLabel="Store Signup" />;
  }

  return <SignupPageContent />;
}
