// Analytics sink (mirrors the original's /api/sink contract: POST JSON → 204, GET → 405).
// Events are accepted and dropped — nothing is stored.
export default function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    res.status(405).json({ error: "method not allowed" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  if (!body || typeof body !== "object" || typeof body.event !== "string") {
    res.status(400).json({ error: "bad payload" });
    return;
  }
  res.status(204).end();
}
