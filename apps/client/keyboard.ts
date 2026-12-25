// Only the focused match owns browser accelerators. A pending permission
// request may resolve after Esc, a disconnect, or even a new request.
export type KeyboardAPI = {
  lock(): Promise<void>;
  unlock(): void;
};
export class KeyboardCapture {
  private requested = false;
  private generation = 0;
  constructor(
    private api: KeyboardAPI | undefined,
    private fallback: () => void,
  ) {}
  async sync(active: boolean) {
    if (!this.api || this.requested === active) return;
    this.requested = active;
    const id = ++this.generation;
    if (!active) {
      this.api.unlock();
      return;
    }
    try {
      await this.api.lock();
      if (!this.requested) this.api.unlock();
    } catch {
      // Avoid repeating denied requests on every frame.
      if (this.generation === id) this.fallback();
    }
  }
}
export function editable(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches("input,textarea,select,[role=textbox]"))
  );
}
export function intercept(e: KeyboardEvent | WheelEvent, active: boolean) {
  if (!active || !e.cancelable || editable(e.target)) return;
  if ("isComposing" in e && e.isComposing) return;
  e.preventDefault();
}
