import LockedMessagingPage from "../../components/LockedMessagingPage";

export default function LockedChatsPage() {
  return (
    <LockedMessagingPage
      mode="user"
      title="Chats locked"
      message="Upgrade to Pro to start chatting with stores."
      showActions
    />
  );
}
