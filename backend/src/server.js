import express from "express";
import cors from "cors";
import { chatRouter } from "./routes/chat.js";
import { executeRouter } from "./routes/execute.js";

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "1mb" }));
app.get("/health", (_, res) => res.json({ status: "ok" }));
app.use("/api/chat", chatRouter);
app.use("/api/execute", executeRouter);
app.listen(4000, () => console.log("Backend on http://localhost:4000"));
