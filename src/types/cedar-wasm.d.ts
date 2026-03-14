/**
 * Ambient type declarations for @cedar-policy/cedar-wasm
 *
 * Cedar WASM is an optional dependency for offline policy validation.
 * These declarations allow TypeScript to compile without the package
 * installed locally (WASM binary may not be available on all platforms).
 *
 * When @cedar-policy/cedar-wasm is installed, its own typings take precedence.
 */
declare module '@cedar-policy/cedar-wasm' {
  export interface DetailedError {
    message: string;
    offset?: number;
    length?: number;
  }

  export interface CheckParseAnswer {
    type: 'success' | 'failure';
    success: boolean;
    errors: DetailedError[];
    warnings?: DetailedError[];
  }

  export function checkParsePolicySet(
    input: string | { staticPolicies: string },
  ): CheckParseAnswer;

  export function checkParseSchema(
    schema: string,
  ): CheckParseAnswer;
}
