import { execFile } from 'child_process';

export interface ExecFileNoThrowResult {
  stdout: string;
  stderr: string;
  status: number;
}

export async function execFileNoThrow(
  file: string,
  args: string[],
  options?: { cwd?: string }
): Promise<ExecFileNoThrowResult> {
  return new Promise((resolve) => {
    execFile(file, args, { cwd: options?.cwd }, (error, stdout, stderr) => {
      if (!error) {
        resolve({ stdout, stderr, status: 0 });
        return;
      }

      const status =
        typeof (error as NodeJS.ErrnoException & { code?: number }).code ===
        'number'
          ? (error as NodeJS.ErrnoException & { code: number }).code
          : 1;

      resolve({ stdout, stderr, status });
    });
  });
}
