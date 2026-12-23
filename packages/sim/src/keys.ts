/**
 * The line through a row of keys at `t`: smooth all the way, not stopping at each one. A joint on its
 * way through a key keeps moving; it only comes to rest where it turns round or holds (a monotone
 * cubic, Fritsch and Carlson 1980), so it never swings past a key, and feet stay above the ground.
 */
export function through(n: number, at: (i: number) => number, v: (i: number) => number, t: number): number {
  if (t <= at(0)) return v(0);
  if (t >= at(n - 1)) return v(n - 1);
  let i = 1;
  while (t > at(i)) i++;
  const slope = (j: number) => (v(j) - v(j - 1)) / (at(j) - at(j - 1));
  /** How fast it passes key `j`. */
  const pass = (j: number) => {
    if (j <= 0 || j >= n - 1) return 0;
    const [a, b] = [slope(j), slope(j + 1)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = at(i) - at(i - 1);
  const k = (t - at(i - 1)) / h;
  const [k2, k3] = [k * k, k * k * k];
  return (
    v(i - 1) * (2 * k3 - 3 * k2 + 1) +
    pass(i - 1) * h * (k3 - 2 * k2 + k) +
    v(i) * (3 * k2 - 2 * k3) +
    pass(i) * h * (k3 - k2)
  );
}
