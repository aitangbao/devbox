import { run } from "./engine";
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ value: await run(data) });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
