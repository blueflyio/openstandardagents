// src/index.ts
import { Resolver } from "did-resolver";
import { getResolver as getWebResolver } from "web-did-resolver";
var resolver = new Resolver(getWebResolver());
async function resolveDid(did) {
  const doc = await resolver.resolve(did);
  return doc.didDocument ?? null;
}
export {
  resolveDid
};
