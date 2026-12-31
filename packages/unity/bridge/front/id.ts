/** A number for a thing the C# side has to know again: the same for as long as it is the same thing. */
const ids = new WeakMap<object, number>();
let last = 0;
export function idOf(thing: object): number {
  let id = ids.get(thing);
  if (id === undefined) ids.set(thing, (id = ++last));
  return id;
}
