"use client";

import { useCallback, useEffect, useState } from "react";

const ONBOARDING_HINT_STORAGE_PREFIX = "neara:onboarding-hint:v1:";

function getOnboardingHintStorageKey(id: string) {
  return `${ONBOARDING_HINT_STORAGE_PREFIX}${id}`;
}

export function hasSeenOnboardingHint(id: string) {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(getOnboardingHintStorageKey(id)) === "1";
  } catch (error) {
    console.warn("Could not read onboarding hint state", error);
    return false;
  }
}

export function markOnboardingHintSeen(id: string) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(getOnboardingHintStorageKey(id), "1");
  } catch (error) {
    console.warn("Could not persist onboarding hint state", error);
  }
}

type UseOnboardingHintOptions = {
  enabled?: boolean;
  autoHideMs?: number;
  delayMs?: number;
};

export function useOnboardingHint(
  id: string,
  {
    enabled = true,
    autoHideMs = 4200,
    delayMs = 420,
  }: UseOnboardingHintOptions = {},
) {
  const [isVisible, setIsVisible] = useState(false);

  const dismiss = useCallback(
    (markSeen = true) => {
      if (markSeen) {
        markOnboardingHintSeen(id);
      }

      setIsVisible(false);
    },
    [id],
  );

  useEffect(() => {
    if (typeof window === "undefined" || !enabled || hasSeenOnboardingHint(id)) {
      return;
    }

    const showTimer = window.setTimeout(() => {
      if (hasSeenOnboardingHint(id)) {
        return;
      }

      setIsVisible(true);
    }, delayMs);

    return () => {
      window.clearTimeout(showTimer);
    };
  }, [delayMs, enabled, id]);

  useEffect(() => {
    if (!enabled || !isVisible || autoHideMs <= 0) {
      return;
    }

    const hideTimer = window.setTimeout(() => {
      dismiss(true);
    }, autoHideMs);

    return () => {
      window.clearTimeout(hideTimer);
    };
  }, [autoHideMs, dismiss, enabled, isVisible]);

  return {
    isVisible: enabled && isVisible,
    dismiss,
  };
}
