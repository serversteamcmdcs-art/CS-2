// An analog stick feeds the same bounded input axes as the keyboard.
export function stick(x: number, y: number, radius: number) {
  const d = Math.hypot(x, y);
  if (radius <= 0 || d < 0.11 * radius || !d) return { f: 0, r: 0, x: 0, y: 0 };
  const strength = Math.min(1, (d / radius - 0.11) / 0.89);
  return {
    f: (-y / d) * strength,
    r: (x / d) * strength,
    x: (x / d) * Math.min(radius, d),
    y: (y / d) * Math.min(radius, d),
  };
}
