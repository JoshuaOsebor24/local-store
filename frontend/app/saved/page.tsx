import { redirect } from "next/navigation";
import { isAuthHomeOnlyTestMode, TestModeDisabledPage } from "../lib/testMode";

export default function SavedPage() {
  if (isAuthHomeOnlyTestMode()) {
    return <TestModeDisabledPage pageLabel="Saved Stores" />;
  }

  redirect("/saved-stores");
}
