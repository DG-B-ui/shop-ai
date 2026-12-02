// Client for the fake Anthropic server (tests/e2e/fake-anthropic/server.ts)
// that the e2e dev server talks to instead of the real API.

export const FAKE_ANTHROPIC_PORT = 3199;
export const FAKE_ANTHROPIC_URL = `http://localhost:${FAKE_ANTHROPIC_PORT}`;

export interface FakeRequest {
  path: string;
  productName: string | null;
  model: string;
  maxTokens: number;
  effort: string | null;
  stream: boolean;
  /** The status the fake answered with. */
  status: number;
}

// Requests whose product name contains `match`.
export async function fakeRequests(match: string): Promise<FakeRequest[]> {
  const response = await fetch(`${FAKE_ANTHROPIC_URL}/__requests?match=${encodeURIComponent(match)}`);
  if (!response.ok) throw new Error(`Fake Anthropic server: ${response.status}`);
  return (await response.json()) as FakeRequest[];
}

// Every request whose product name contains `match` fails with this status and
// JSON body until clearFailures(match). Not once: the SDK retries some errors
// (529, 429, 5xx) by itself.
export async function failRequests(match: string, status: number, body: unknown): Promise<void> {
  const response = await fetch(`${FAKE_ANTHROPIC_URL}/__fail-next`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ match, status, body }),
  });
  if (!response.ok) throw new Error(`Fake Anthropic server: ${response.status}`);
}

export async function clearFailures(match: string): Promise<void> {
  const response = await fetch(`${FAKE_ANTHROPIC_URL}/__fail-next?match=${encodeURIComponent(match)}`, {
    method: "DELETE",
  });
  if (!response.ok) throw new Error(`Fake Anthropic server: ${response.status}`);
}
