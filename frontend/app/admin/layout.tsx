import type { ReactNode } from "react";
import AdminShell from "./components/AdminShell";
import { isAuthHomeOnlyTestMode, TestModeDisabledPage } from "../lib/testMode";

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (isAuthHomeOnlyTestMode()) {
    return <TestModeDisabledPage pageLabel="Admin" />;
  }

  return <AdminShell>{children}</AdminShell>;
}
