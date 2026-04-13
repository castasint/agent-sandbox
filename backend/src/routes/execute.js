import { Router } from "express";
import { executeCode } from "../services/executor.js";

const router = Router();

router.post("/", async (req, res) => {
  const { code, language } = req.body;
  if (!code || !language) return res.status(400).json({ error: "code and language required" });
  if (language !== "python") return res.status(400).json({ error: "Only Python runs server-side. JS/React run in the browser." });

  try {
    res.json(await executeCode(code, language));
  } catch (err) {
    res.status(500).json({ stdout: "", stderr: err.message, exitCode: 1, timedOut: false });
  }
});

export { router as executeRouter };
