export const DEFAULT_SERVER = "http://localhost:8077";

export async function loadSettings() {
  const { server = DEFAULT_SERVER, token = "" } = await chrome.storage.local.get(["server", "token"]);
  return { server: server.replace(/\/+$/, ""), token };
}

export async function call(path, { method = "GET", body } = {}) {
  const { server, token } = await loadSettings();
  if (!token) throw new Error("Add your capture token in the extension options first.");
  let response;
  try {
    response = await fetch(`${server}/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Can't reach JobWatch at ${server}. Is it running?`);
  }
  if (response.status === 401) throw new Error("JobWatch rejected the token. Check it in the extension options.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `JobWatch answered ${response.status}`);
  return data;
}
