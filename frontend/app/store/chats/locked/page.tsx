import LockedMessagingPage from "../../../components/LockedMessagingPage";

export default function LockedStoreInboxPage() {
  return (
    <LockedMessagingPage
      mode="owner"
      title="Inbox locked"
      message="Upgrade to Pro to view and reply to customer messages."
      showActions={false}
    />
  );
}
