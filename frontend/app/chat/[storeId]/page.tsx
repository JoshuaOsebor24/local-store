import { redirect } from "next/navigation";

type LegacyChatPageProps = {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LegacyChatPage({
  params,
  searchParams,
}: LegacyChatPageProps) {
  const { storeId } = await params;
  const resolvedSearchParams = await searchParams;
  const nextSearchParams = new URLSearchParams();

  nextSearchParams.set("store", storeId);

  Object.entries(resolvedSearchParams).forEach(([key, value]) => {
    const nextValue = firstValue(value);

    if (!nextValue || key === "store") {
      return;
    }

    nextSearchParams.set(key, nextValue);
  });

  redirect(`/chats?${nextSearchParams.toString()}`);
}
