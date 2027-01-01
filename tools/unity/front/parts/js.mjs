/** Numbers and JSON. */
export async function ask() {
  const buf = new DataView(new ArrayBuffer(8));
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  // eslint-disable-next-line no-loss-of-precision
  const numbers = [0, 1, -1, 0.1, 0.30000000000000004, 1.005, 0.5, 1.5, 2.5, -0.5, -1.5, -2.5, 1e21, 1e20, 123456789012345680000, 1e-6, 1e-7, 1.5e-9, 5e-324, 1.7976931348623157e308, 0.000001234, 8.345, 84.33333333333333, 100, 1234.5678, 4503599627370497.5, 0.49999999999999994]; // prettier-ignore
  while (numbers.length < 4000) {
    buf.setUint32(0, rnd());
    buf.setUint32(4, rnd());
    const n = buf.getFloat64(0);
    if (Number.isFinite(n)) numbers.push(n);
    numbers.push((rnd() / 2 ** 32) * 1000, (rnd() % 100000) / 100);
  }
  const texts = ['{"b":1,"2":"x","a":[1,2,{}],"1":null,"b":3}', '{"a":1,}', "{'a':1}", '[1,2', '01', '1.', '-', '-0', '1e5', '"\\ud800"', '"\\ud83d\\ude00 é \\u0001 \\/ \\n"', ' [ true , false , null ] ', 'nul', '', '1 2', '{"a":{"b":{"c":[[],{}]}}}', '"a\nb"', '12.5px', '.5em', '-3e2x', '+7', 'abc', '1e', '5.', '{"4294967295":1,"4294967294":2,"01":3,"1":4}', '/*x*/1', 'NaN']; // prettier-ignore
  const safe = (t) => {
    try {
      return JSON.parse(t);
    } catch {
      return undefined;
    }
  };
  const again = (t, n) => (safe(t) === undefined ? null : JSON.stringify(safe(t), null, n));
  return {
    text: JSON.stringify({ numbers, texts }),
    want: {
      numbers: numbers.map(String),
      fixed: numbers.map((n) => [0, 1, 2, 3].map((p) => (n === 0 ? 0 : n).toFixed(p))),
      round: numbers.map((n) => String(Math.round(n))),
      texts: texts.map((t) => again(t, 0)),
      wide: texts.map((t) => again(t, 2)),
      floats: texts.map((t) => String(parseFloat(t))),
    },
  };
}
