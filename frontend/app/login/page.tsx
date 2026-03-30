"use client";

import AuthLoginPage from "../components/AuthLoginPage";
import { AUTH_MESSAGES } from "../lib/messages";

export default function LoginPage() {
  return (
    <AuthLoginPage
      brandTitle="Neara"
      brandSubtitle="Find stores around you"
      introEyebrow="Welcome back"
      introText="Use one Neara account across Pro and store mode."
      successText={AUTH_MESSAGES.login.success}
      defaultReturnTo="/"
      footerPrefix="Don't have an account?"
      footerHref="/register"
      footerLinkLabel="Sign up"
      preserveReturnToInFooter
    />
  );
}
