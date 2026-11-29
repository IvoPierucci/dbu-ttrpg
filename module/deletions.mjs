/**
 * A key taken off in an update, the way the Foundry running asks for it. Foundry 14 warns at the legacy `"a.-=b": null` ("You are
 * specifying a forced deletion key ... using legacy syntax", the user's console, 2026-11-29) and asks for `{b: _del}` - its deletion
 * operator. Before it (Foundry 13), the legacy key. No imports, so it is read from anywhere.
 */

/** The deletion operator where there is one - Foundry 14's global `_del` - or null. */
function deletionOperator() {
  if (globalThis._del) return globalThis._del;
  const Op = globalThis.foundry?.data?.operators?.ForcedDeletion;
  return Op ? new Op() : null;
}

/** `{ "<path>": _del }` - or, without the operator, `{ "<parent>.-=<key>": null }`. Spread into an update. */
export function unset(path) {
  const op = deletionOperator();
  if (op) return { [path]: op };
  const at = String(path).lastIndexOf(".");
  return { [`${String(path).slice(0, at + 1)}-=${String(path).slice(at + 1)}`]: null };
}

/** Whether a value is a deletion operator. */
function isDeletion(value) {
  const Op = globalThis.foundry?.data?.operators?.ForcedDeletion;
  return Boolean(value && ((value === globalThis._del) || (Op && (value instanceof Op))));
}

/**
 * A flat update with its deletions as legacy keys - what can be sent over the socket, the operator being no JSON (chat.mjs
 * requestActorUpdate); `asOperators` turns them back where it is applied.
 */
export function deletionsAsKeys(changes) {
  return Object.fromEntries(Object.entries(changes ?? {}).map(([key, value]) => {
    if (!isDeletion(value)) return [key, value];
    const at = key.lastIndexOf(".");
    return [`${key.slice(0, at + 1)}-=${key.slice(at + 1)}`, null];
  }));
}

/** A flat update's legacy deletion keys as the operator, where Foundry has one. */
export function deletionsAsOperators(changes) {
  if (!deletionOperator()) return changes;
  return Object.fromEntries(Object.entries(changes ?? {}).flatMap(([key, value]) => {
    const legacy = /^(.*?\.)?-=([^.]+)$/.exec(key);
    return legacy ? Object.entries(unset(`${legacy[1] ?? ""}${legacy[2]}`)) : [[key, value]];
  }));
}
