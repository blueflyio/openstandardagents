import type { operations } from './codegen/compliance-engine.openapi.js';

export type OssaValidateRequest =
  operations['validateOssaManifest']['requestBody']['content']['application/json'];

export type OssaValidateResponse =
  operations['validateOssaManifest']['responses']['200']['content']['application/json'];

export async function validateViaComplianceEngine(
  baseUrl: string,
  body: OssaValidateRequest,
  init?: RequestInit,
): Promise<OssaValidateResponse> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/v1/compliance/ossa/validate`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    body: JSON.stringify(body),
    ...init,
  });
  if (!res.ok) {
    throw new Error(`compliance-engine validate failed: ${res.status}`);
  }
  return (await res.json()) as OssaValidateResponse;
}
