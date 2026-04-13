import React, { useState, useRef, useEffect, useCallback } from "react";
import ChatMessage from "./components/ChatMessage.jsx";
import CanvasPanel from "./components/CanvasPanel.jsx";
import { useArtifacts } from "./context/ArtifactContext.jsx";
import { isExecutable, detectTitle } from "./utils/artifactUtils.js";
import { Send, Trash2, Zap, ChevronDown, ChevronUp, MessageSquare, Cpu, Box, Monitor, ArrowRight } from "lucide-react";

// Parse streaming markdown to find open/closed code blocks
function parseStreamingBlocks(text) {
  const blocks = [];
  const regex = /```(\w+)\n/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const lang = match[1].toLowerCase();
    const startContent = match.index + match[0].length;
    // Find the closing ```
    const closeIdx = text.indexOf("\n```", startContent);
    const isClosed = closeIdx !== -1;
    const code = isClosed
      ? text.slice(startContent, closeIdx)
      : text.slice(startContent);
    blocks.push({ language: lang, code, isClosed, openIndex: match.index });
  }
  return blocks;
}

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  // Track streaming artifacts: openIndex -> artifactId
  const streamMapRef = useRef({});

  const {
    canvasOpen, createArtifact, updateStreaming, finishStreaming,
    clear: clearArtifacts,
  } = useArtifacts();

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => { inputRef.current?.focus(); }, []);

  // Process streaming text to create/update artifacts in real-time
  const processStream = useCallback((fullText) => {
    const blocks = parseStreamingBlocks(fullText);

    for (const block of blocks) {
      if (!isExecutable(block.language)) continue;
      const key = block.openIndex;

      if (!streamMapRef.current[key]) {
        // New code block detected — create streaming artifact
        const id = createArtifact(
          "Generating...",
          block.language,
          block.code,
          true // isStreaming
        );
        streamMapRef.current[key] = id;
      } else {
        // Existing block — update with new code
        const id = streamMapRef.current[key];
        if (block.isClosed) {
          const title = detectTitle(block.code, block.language);
          finishStreaming(id, block.code, title);
        } else {
          updateStreaming(id, block.code);
        }
      }
    }
  }, [createArtifact, updateStreaming, finishStreaming]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || streaming) return;
    const userMsg = { role: "user", content: text };
    const newMsgs = [...messages, userMsg];
    setMessages([...newMsgs, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);
    streamMapRef.current = {};

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMsgs.map(m => ({ role: m.role, content: m.content })) }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "", full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const ev = JSON.parse(line.slice(6).trim());
            if (ev.type === "delta" && ev.text) {
              full += ev.text;
              setMessages(p => { const u = [...p]; u[u.length - 1] = { role: "assistant", content: full }; return u; });
              processStream(full);
            }
            if (ev.type === "error") {
              full += `\n\n**Error:** ${ev.message}`;
              setMessages(p => { const u = [...p]; u[u.length - 1] = { role: "assistant", content: full }; return u; });
            }
          } catch {}
        }
      }
    } catch (err) {
      setMessages(p => { const u = [...p]; u[u.length - 1] = { role: "assistant", content: `**Connection error:** ${err.message}` }; return u; });
    } finally {
      setStreaming(false);
      streamMapRef.current = {};
    }
  }, [input, messages, streaming, processStream]);

  const executePython = useCallback(async (code) => {
    try {
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language: "python" }),
      });
      return await res.json();
    } catch (err) {
      return { stdout: "", stderr: `Execution failed: ${err.message}`, exitCode: 1, timedOut: false };
    }
  }, []);

  const handleClear = () => {
    setMessages([]);
    clearArtifacts();
    streamMapRef.current = {};
    inputRef.current?.focus();
  };

  const suggestions = [
    "Build a React todo list with add and delete",
    "Write a Python script to analyze sample sales data with pandas",
    "Create a React calculator app",
    "Write a JS function that finds all prime numbers up to 100",
  ];

  const flowSteps = [
    { icon: <MessageSquare size={20} />, label: "You ask", desc: "Natural language prompt", color: "var(--accent)" },
    { icon: <Cpu size={20} />, label: "Claude generates", desc: "Code in JS, React, or Python", color: "#8b5cf6" },
    { icon: <Box size={20} />, label: "Language router", desc: "Auto-detects and routes code", color: "#f59e0b" },
    { icon: <Monitor size={20} />, label: "Sandbox executes", desc: "Browser iframe or Docker container", color: "var(--green)" },
  ];

  return (
    <div className="app-shell">
      <div className={`chat-column ${canvasOpen ? "chat-column-narrow" : ""}`}>
        <header className="header">
          <div className="header-left">
            <div className="logo"><Zap size={18} /></div>
            <div>
              <h1>AgentSandbox</h1>
              <p>Sandboxed code execution for AI agents</p>
            </div>
          </div>
          <button className="icon-btn" onClick={handleClear} title="Clear"><Trash2 size={16} /></button>
        </header>

        <main className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <div className="empty-icon"><Zap size={36} strokeWidth={1.2} /></div>
              <h2>What would you like to build?</h2>
              <p>Ask for React components (rendered live), JavaScript (runs in browser), or Python (runs in Docker).</p>

              <button className="how-toggle" onClick={() => setShowHowItWorks(v => !v)}>
                How it works {showHowItWorks ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {showHowItWorks && (
                <div className="how-section">
                  <div className="flow-steps">
                    {flowSteps.map((step, i) => (
                      <React.Fragment key={i}>
                        <div className="flow-step">
                          <div className="flow-icon" style={{ background: step.color + "18", color: step.color }}>{step.icon}</div>
                          <div className="flow-label">{step.label}</div>
                          <div className="flow-desc">{step.desc}</div>
                        </div>
                        {i < flowSteps.length - 1 && <div className="flow-arrow"><ArrowRight size={16} /></div>}
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="exec-paths">
                    <div className="exec-path">
                      <div className="exec-path-header" style={{ borderColor: "var(--accent)" }}>
                        <span className="exec-badge" style={{ background: "var(--accent)" }}>Browser Sandbox</span>
                        <span className="exec-langs">JS / TS / React</span>
                      </div>
                      <div className="exec-path-body">
                        <div className="exec-detail">Runs in sandboxed iframe</div>
                        <div className="exec-detail">Instant execution (~5ms)</div>
                        <div className="exec-detail">React gets live UI preview</div>
                      </div>
                    </div>
                    <div className="exec-path">
                      <div className="exec-path-header" style={{ borderColor: "var(--green)" }}>
                        <span className="exec-badge" style={{ background: "var(--green)" }}>Docker Container</span>
                        <span className="exec-langs">Python</span>
                      </div>
                      <div className="exec-path-body">
                        <div className="exec-detail">Fresh container per run</div>
                        <div className="exec-detail">128MB RAM, 10s timeout</div>
                        <div className="exec-detail">numpy, pandas, matplotlib</div>
                        <div className="exec-detail">Network enabled for API calls</div>
                        <div className="exec-detail">Destroyed after execution</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="suggestions">
                {suggestions.map(s => (
                  <button key={s} className="suggestion" onClick={() => { setInput(s); inputRef.current?.focus(); }}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((msg, i) => (
            <ChatMessage key={i} message={msg} isStreaming={streaming && i === messages.length - 1} />
          ))}
          <div ref={endRef} />
        </main>

        <footer className="input-area">
          <div className="input-wrap">
            <textarea
              ref={inputRef} value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Ask me to build something..." rows={1} disabled={streaming}
            />
            <button className="send-btn" onClick={send} disabled={!input.trim() || streaming}><Send size={18} /></button>
          </div>
          <p className="hint">Code streams live into Canvas. Cmd+Enter to run.</p>
        </footer>
      </div>

      {canvasOpen && <CanvasPanel executePython={executePython} />}
    </div>
  );
}
