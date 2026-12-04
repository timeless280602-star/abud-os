// The phone bridge always listens on port 3210, and vitest runs test files in parallel, so two files that start
// a bridge can collide. Wait for the other file to release the port instead of failing.
export async function startOnSharedPort<T>(start: () => Promise<T>, tries = 40): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await start(); } catch (e) {
      if (i >= tries || !/EADDRINUSE/.test(String((e as Error)?.message ?? e))) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}
