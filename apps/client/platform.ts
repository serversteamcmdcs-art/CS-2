// Device-specific preferences stay on this device even on a shared account.
export function read(key: string) {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
export function save(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* Ephemeral session in private browsers. */
  }
}
export const touchDevice =
  matchMedia("(pointer:coarse)").matches ||
  ((navigator.maxTouchPoints > 0 || "ontouchstart" in window) &&
    (matchMedia("(hover:none)").matches ||
      Math.min(screen.width, screen.height) < 800));
export const inputMode = read("frontier.input") || "auto";
export const touchMode = (mode: string) =>
  mode === "touch" || (mode !== "mouse" && touchDevice);
export function visualViewportSize() {
  const vv = window.visualViewport;
  document.documentElement.style.setProperty(
    "--visible",
    Math.round(vv?.height ?? innerHeight) + "px",
  );
  document.documentElement.style.setProperty(
    "--top",
    Math.round(vv?.offsetTop ?? 0) + "px",
  );
}
visualViewportSize();
window.visualViewport?.addEventListener("resize", visualViewportSize);
window.visualViewport?.addEventListener("scroll", visualViewportSize);
addEventListener("resize", visualViewportSize);
