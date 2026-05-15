type ValidationIssue = {
    path: string;
    message: string;
};
type ValidationResult = {
    valid: boolean;
    errors: ValidationIssue[];
};
declare function validateAgentDocument(doc: unknown): Promise<ValidationResult>;
declare function validateWorkflowDocument(doc: unknown): Promise<ValidationResult>;
declare function validateManifestFile(filePath: string): Promise<ValidationResult>;

export { type ValidationIssue, type ValidationResult, validateAgentDocument, validateManifestFile, validateWorkflowDocument };
