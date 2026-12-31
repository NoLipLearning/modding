/** As much of a web page as the scenes touch: a canvas nobody looks at. */
const nothing: unknown = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing),
  apply: () => nothing,
  set: () => true,
});
const page = globalThis as Record<string, unknown>;
page.document ??= { createElement: () => ({ getContext: () => nothing }), createElementNS: () => nothing };
export {};
