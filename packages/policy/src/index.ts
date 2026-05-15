export type OssaValidateRequest = {
  manifest: Record<string, unknown>;
};

export type OssaValidateResponse = {
  valid: boolean;
  errors?: Array<{ path?: string; message: string }>;
};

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
