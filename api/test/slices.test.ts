import { expect, it } from "vitest";
import { bookText } from "./support/book";
import { emulatorToken, startStack } from "./support/stack";

it("finishes a book across many very short runs, as on a serverless host", async () => {
  const api = 3411;
  const stack = await startStack({ api, firestore: 3412, providers: 3413, env: { PUBLIC_API_URL: `http://127.0.0.1:${api}`, JOB_BUDGET_MS: "1" } });
  try {
    const headers = { Authorization: `Bearer ${emulatorToken("slices")}` };
    const call = async (method: string, path: string, body?: unknown) =>
      (await fetch(`${stack.base}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })).json();
    const { documentId, upload } = await call("POST", "/documents/upload", { fileName: "bees.txt", fileSize: bookText.length });
    await fetch(stack.base + upload.url, { method: "PUT", headers: { ...headers, ...upload.headers }, body: bookText });
    await call("POST", "/documents/process", { documentId });
    let status = "";
    for (let i = 0; i < 200 && !["completed", "failed"].includes(status); i++) {
      await new Promise((r) => setTimeout(r, 200));
      status = (await call("GET", `/documents/${documentId}/status`)).processingStatus;
    }
    expect(status).toBe("completed");
    expect(stack.services.calls.filter((c) => c === "issues")).toHaveLength(2); // Each chapter was made once.
  } finally {
    await stack.stop();
  }
});
