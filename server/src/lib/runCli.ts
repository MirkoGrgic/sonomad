/** Runs a command and turns a failure into a short message and exit code 1. */
export async function runCli(command: () => Promise<void>): Promise<void> {
  try {
    await command();
  } catch (error) {
    console.error(describe(error));
    process.exitCode = 1;
  }
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = 'code' in error ? error.code : undefined;
  if (code === 'ECONNREFUSED') {
    return 'PostgreSQL does not answer. Check that it is installed and running.';
  }
  if (code === '28P01') return 'PostgreSQL rejected the password.';
  if (error.name === 'ConfigError') return error.message;
  return error.stack ?? error.message;
}
