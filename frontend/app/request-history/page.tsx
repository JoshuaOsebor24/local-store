import { redirect } from "next/navigation";
import { isAuthHomeOnlyTestMode, TestModeDisabledPage } from "../lib/testMode";

export default function RequestHistoryRedirectPage() {
  if (isAuthHomeOnlyTestMode()) {
    return <TestModeDisabledPage pageLabel="Request History" />;
  }

  redirect("/chats");
}
