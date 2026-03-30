"use client";

type AddressSearchHelperProps = {
  mode: "guidance" | "empty";
  visible: boolean;
};

const GUIDANCE_ITEMS = [
  "Choose a suggested address for accuracy",
  "Or use your current location",
  "You can adjust the pin on the map later",
];

const EMPTY_ITEMS = [
  "selecting a suggestion",
  "adding a nearby landmark",
  "using your current location",
];

export default function AddressSearchHelper({
  mode,
  visible,
}: AddressSearchHelperProps) {
  const items = mode === "empty" ? EMPTY_ITEMS : GUIDANCE_ITEMS;

  return (
    <div
      aria-hidden={!visible}
      className={[
        "overflow-hidden transition-all duration-300 ease-out",
        visible
          ? "mt-3 max-h-56 translate-y-0 opacity-100"
          : "max-h-0 -translate-y-1 opacity-0 pointer-events-none",
      ].join(" ")}
    >
      <div className="rounded-[20px] border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
        <p
          className={[
            "text-sm font-medium",
            mode === "empty" ? "text-rose-100" : "text-slate-100",
          ].join(" ")}
        >
          {mode === "empty" ? "We couldn’t find that address" : "How this works"}
        </p>

        {mode === "empty" ? (
          <p className="mt-2 text-sm text-slate-400">Try:</p>
        ) : null}

        <ul className="mt-2 space-y-2 text-sm text-slate-300">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-[0.4rem] h-1.5 w-1.5 rounded-full bg-blue-300/80" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
