"use client";

import AuthLoginPage from "../components/AuthLoginPage";
import { AUTH_MESSAGES } from "../lib/messages";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";

export default function OwnerLoginPage() {
  if (isTestModeRouteDisabled("owner-login")) {
    return <TestModeDisabledPage pageLabel="Owner Login" />;
  }

  return (
    <AuthLoginPage
      brandTitle="Neara Store"
      brandSubtitle="Manage your store"
      introEyebrow="Owner access"
      introText="Use your Neara account for store mode and Pro."
      loginMode="owner"
      successText={AUTH_MESSAGES.login.success}
      defaultReturnTo="/store-mode"
      footerPrefix="Need a store?"
      footerHref="/signup"
      footerLinkLabel="Create your store"
    />
  );
}
