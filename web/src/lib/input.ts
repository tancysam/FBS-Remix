const MODIFIERS = ["Shift", "Meta", "Control", "Alt"];

const mark = (input: "keys" | "pointer") => {
  const root = document.documentElement;
  // Nothing eases in after a key press: while this is "keys", index.css and ui/kit.css drop every entrance.
  if (root.dataset["input"] !== input) root.dataset["input"] = input;
};

export function trackInput(): void {
  window.addEventListener("keydown", (e) => !MODIFIERS.includes(e.key) && mark("keys"), true);
  window.addEventListener("pointerdown", () => mark("pointer"), true);
}

export const byKeyboard = (): boolean => document.documentElement.dataset["input"] === "keys";

/** Macs, iPhones and iPads use ⌘ where other systems use Ctrl. The shortcuts accept either; this is only what the labels show. */
const apple = /mac|iphone|ipad|ipod/i.test(
  (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || navigator.userAgent,
);

/** The modifier key as it is printed on this keyboard ("⌘" or "Ctrl"), and its name for screen readers and tooltips. */
export const MOD = apple ? { key: "⌘", name: "Cmd" } : { key: "Ctrl", name: "Ctrl" };
