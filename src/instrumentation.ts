export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const net = (await import(/* webpackIgnore: true */ "node:net")) as typeof import("node:net");
  const { recordListeningAddress } = await import("./lib/enquiry");
  const prototype = net.Server.prototype as typeof net.Server.prototype & {
    __jldListenProbe?: boolean;
  };
  if (prototype.__jldListenProbe) return;
  prototype.__jldListenProbe = true;
  const original = prototype.listen;
  prototype.listen = function listen(this: InstanceType<typeof net.Server>, ...args: unknown[]) {
    const result = original.apply(this, args as Parameters<typeof original>);
    const capture = () => {
      const address = this.address();
      if (address && typeof address === "object") recordListeningAddress(address.address);
    };
    if (this.listening) capture();
    else this.once("listening", capture);
    return result;
  } as typeof original;
}
