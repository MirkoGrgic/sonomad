/** Uses the global timer, which tests can replace, unlike `node:timers/promises`. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
