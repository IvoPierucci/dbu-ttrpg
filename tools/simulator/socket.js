// Foundry's socket, answered in this page and in memory: no server behind it, no world, nothing kept once the page is closed.
window.simErrors = [];
addEventListener("error", event => simErrors.push(`ERROR ${event.message} @${(event.filename || "").split("/").pop()}:${event.lineno}`));
addEventListener("unhandledrejection", event => simErrors.push(`REJECTED ${event.reason?.stack ?? event.reason}`));
{
  const own = console.error;
  console.error = (...said) => {
    const text = said.map(each => each?.stack ?? String(each)).join(" ").slice(0, 900);
    // Of the window's size, never of the system.
    if (!/requires usable window dimensions/.test(text)) simErrors.push(`CONSOLE ${text}`);
    own(...said);
  };
}

const GM = "gmgmgmgmgmgmgmgm";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => Array.from({ length: 16 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");

class SimSocket {
  constructor() {
    this.session = { sessionId: "sim", userId: GM };
    this.io = { on() {} };
    this.connected = true;
  }
  on(event, listener) {
    if (event === "session") setTimeout(() => listener(this.session), 0);
    return this;
  }
  once(event, listener) { return this.on(event, listener); }
  off() {} prependAny() {} offAny() {} onAny() {} disconnect() {} emitEvent() {}

  /** What the server would answer a write with: what is created given its id, the rest as it was asked. */
  written(request) {
    const { type, action, operation } = JSON.parse(JSON.stringify(request));
    const result = (action === "create") ? operation.data.map(data => ({ ...data, _id: data._id || newId() }))
      : (action === "update") ? operation.updates
      : (action === "delete") ? operation.ids : [];
    if ((type === "Setting") && (action === "create")) for (const setting of result) setting.user ??= null;
    for (const key of ["data", "updates", "ids"]) delete operation[key];
    return { type, action, timestamp: Date.now(), broadcast: true, operation, userId: GM, result };
  }

  emit(event, ...args) {
    const answer = (typeof args.at(-1) === "function") ? args.pop() : () => {};
    const say = value => queueMicrotask(() => answer(value));
    if (event === "world") fetch("/sim/world.json").then(response => response.json()).then(answer);
    else if (event === "template") {
      fetch(`/${args[0].replace(/^\//, "")}`).then(async response =>
        answer(response.ok ? { html: await response.text(), success: true } : { error: `no template ${args[0]}` }));
    }
    else if (event === "modifyDocument") {
      try { say(this.written(args[0])); }
      catch (error) { say({ error: { message: error.message, stack: error.stack } }); }
    }
    else if (event === "modifyDocumentBatch") say({ results: args[0].map(request => this.written(request)) });
    else say({ getWorldStatus: true, time: Date.now() }[event] ?? {});
    return this;
  }
}
window.io = { connect: () => new SimSocket() };
localStorage.setItem("core.noCanvas", "true");
