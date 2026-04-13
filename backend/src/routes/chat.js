import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";

const router = Router();
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are a helpful coding assistant in an app that can execute code live. The app supports two execution environments:

BROWSER EXECUTION (instant):
- JavaScript, TypeScript → runs in a sandboxed iframe
- React/JSX/TSX components → rendered as live UI preview

SERVER EXECUTION (Docker):
- Python → runs in an isolated Docker container with numpy, pandas, matplotlib

Rules:
1. Always wrap executable code in a fenced code block with the correct language tag:
   \`\`\`javascript, \`\`\`jsx, \`\`\`python
2. IMPORTANT: For React components, always use \`\`\`jsx (NOT tsx). Do NOT use TypeScript syntax — no type annotations, no interfaces, no generics. The sandbox runs plain JavaScript with JSX.
3. Always include console.log() or print() so the user sees output
4. For React components: Don't import React (it's available globally). Use inline styles or simple CSS.
5. Make code self-contained and runnable with test data
6. When asked to "build a UI" or "create a component", use JSX/React

Example React component format:
\`\`\`jsx
function App() {
  const [count, setCount] = React.useState(0);
  return (
    <div style={{padding: 20, fontFamily: 'sans-serif'}}>
      <h1>Counter: {count}</h1>
      <button onClick={() => setCount(c => c + 1)}>Increment</button>
    </div>
  );
}
\`\`\``;

router.post("/", async (req, res) => {
  const { messages } = req.body;
  if (!messages?.length) return res.status(400).json({ error: "messages required" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    let stream, lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        stream = await client.messages.stream({
          model: "claude-sonnet-4-6",
          max_tokens: 4096,
          system: SYSTEM_PROMPT,
          messages: messages.map(m => ({ role: m.role, content: m.content })),
        });
        break;
      } catch (e) {
        lastErr = e;
        if (e.status === 529 && attempt < 2) {
          await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        throw e;
      }
    }

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta?.text) {
        res.write(`data: ${JSON.stringify({ type: "delta", text: event.delta.text })}\n\n`);
      }
      if (event.type === "message_stop") {
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
      }
    }
    res.end();
  } catch (err) {
    const msg = err.message || "Unknown error";
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: "error", message: msg })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: msg });
    }
  }
});

export { router as chatRouter };
