const identities = new WeakMap<object, number>();
let sequence = 0;
/** Repeated plays of the same card are different flights. Old DOM/timers must
 * not acquire the callbacks belonging to a newer flight. */
export function presentationIdentity(value: object) {
  let id = identities.get(value);
  if (id === undefined) {
    id = ++sequence;
    identities.set(value, id);
  }
  return id;
}
