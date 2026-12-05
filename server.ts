import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SkillTimeEngine } from "./src/server/skilltimeEngine.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const app = express();
app.use(express.json());
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    return next(err);
  },
);

function parseStrictNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

const engine = new SkillTimeEngine(true);

app.get("/api/state", (_req, res) => {
  res.json(engine.get_state());
});

app.get("/api/users/:userId/history", (req, res) => {
  const detail = engine.get_user_detail(req.params.userId);
  if (!detail) {
    return res.status(404).json({ error: `Unknown user ID: ${req.params.userId}.` });
  }
  return res.json(detail);
});

app.post("/api/users", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id : "";
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  const result = engine.register_user(userId, name);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.status(201).json({ message: result.message, state: engine.get_state() });
});

app.post("/api/users/:userId/skills", (req, res) => {
  const skill = typeof req.body?.skill === "string" ? req.body.skill : "";
  const result = engine.add_skill(req.params.userId, skill);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ message: result.message, state: engine.get_state() });
});

app.post("/api/users/:userId/rate", (req, res) => {
  const rating = parseStrictNumber(req.body?.rating);
  const result = engine.rate_provider(req.params.userId, rating);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ message: result.message, state: engine.get_state() });
});

app.get("/api/match-preview", (req, res) => {
  const skill = typeof req.query.skill === "string" ? req.query.skill : "";
  const requesterId =
    typeof req.query.requester_id === "string" && req.query.requester_id.trim()
      ? req.query.requester_id.trim()
      : null;
  return res.json(engine.preview_match(skill, requesterId));
});

app.post("/api/requests", (req, res) => {
  const requesterId =
    typeof req.body?.requester_id === "string" ? req.body.requester_id : "";
  const skill = typeof req.body?.skill === "string" ? req.body.skill : "";
  const urgent = Boolean(req.body?.urgent);
  const result = engine.request_service(requesterId, skill, urgent);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.status(201).json({ ...result, state: engine.get_state() });
});

app.delete("/api/requests/:requestId", (req, res) => {
  const result = engine.cancel_request(req.params.requestId);
  if (!result.ok) {
    return res.status(404).json({ error: result.error });
  }
  return res.json({ message: result.message, state: engine.get_state() });
});

app.post("/api/services/:providerId/complete", (req, res) => {
  const hours = parseStrictNumber(req.body?.hours);
  const result = engine.complete_service(req.params.providerId, hours);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ ...result, state: engine.get_state() });
});

app.post("/api/undo", (_req, res) => {
  const result = engine.undo_last_transaction();
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ ...result, state: engine.get_state() });
});

app.post("/api/demo/load", (_req, res) => {
  const result = engine.load_demo_data();
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({
    message: "Demo users, ratings, and skills loaded.",
    state: engine.get_state(),
  });
});

app.post("/api/demo/reset", (req, res) => {
  const clearOnly = Boolean(req.body?.clear);
  engine.reset(!clearOnly);
  return res.json({
    message: clearOnly
      ? "Workspace cleared to an empty community."
      : "Workspace reset with the 8 demo workers and skills.",
    state: engine.get_state(),
  });
});

app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SkillTime server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
