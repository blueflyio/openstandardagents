import { Resolver } from 'did-resolver';
import { getResolver as getWebResolver } from 'web-did-resolver';

const resolver = new Resolver(getWebResolver());

export async function resolveDid(did: string): Promise<unknown | null> {
  const doc = await resolver.resolve(did);
  return doc.didDocument ?? null;
}
