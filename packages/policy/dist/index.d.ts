type OssaValidateRequest = {
    manifest: Record<string, unknown>;
};
type OssaValidateResponse = {
    valid: boolean;
    errors?: Array<{
        path?: string;
        message: string;
    }>;
};
declare function validateViaComplianceEngine(baseUrl: string, body: OssaValidateRequest, init?: RequestInit): Promise<OssaValidateResponse>;

export { type OssaValidateRequest, type OssaValidateResponse, validateViaComplianceEngine };
