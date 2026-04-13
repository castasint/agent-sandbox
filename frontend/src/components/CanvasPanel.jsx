import React, { useState, useRef, useEffect, useCallback } from "react";
import { X, Play, Loader, Copy, Check, ChevronLeft, ChevronRight, Save, CheckCircle, XCircle, Sparkles } from "lucide-react";
import { useArtifacts } from "../context/ArtifactContext.jsx";
import { classifyLanguage, buildPreviewHTML, execInBrowser } from "../utils/artifactUtils.js";

const LANG_META = {
  javascript: { label: "JavaScript", color: "#f7df1e", textColor: "#000" },
  js: { label: "JavaScript", color: "#f7df1e", textColor: "#000" },
  typescript: { label: "TypeScript", color: "#3178c6", textColor: "#fff" },
  ts: { label: "TypeScript", color: "#3178c6", textColor: "#fff" },
  python: { label: "Python", color: "#3776ab", textColor: "#fff" },
  py: { label: "Python", color: "#3776ab", textColor: "#fff" },
  jsx: { label: "JSX", color: "#61dafb", textColor: "#000" },
  tsx: { label: "TSX", color: "#61dafb", textColor: "#000" },
};

export default function CanvasPanel({ executePython }) {
  const {
    artifacts, activeId, activeTab, canvasOpen,
    setTab, setVersion, closeCanvas, addVersion, setOutput, setRunning,
  } = useArtifacts();

  const [editCode, setEditCode] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewRendered, setPreviewRendered] = useState(false);
  const [previewError, setPreviewError] = useState(null);

  const iframeRef = useRef(null);
  const renderedRef = useRef(false);
  const textareaRef = useRef(null);
  const streamCodeRef = useRef(null);
  const pendingPreviewRef = useRef(null);
  const prevStreamingRef = useRef(false);

  const artifact = activeId ? artifacts[activeId] : null;
  if (!artifact || !canvasOpen) return null;

  const version = artifact.versions[artifact.currentVersion];
  const code = version.code;
  const lang = artifact.language;
  const meta = LANG_META[lang] || { label: lang, color: "#888", textColor: "#fff" };
  const type = classifyLanguage(lang);
  const isStreaming = artifact.isStreaming;

  // Sync editor when version/artifact changes (only when not streaming)
  useEffect(() => {
    if (!isStreaming) {
      setEditCode(code);
      setIsDirty(false);
    }
  }, [code, activeId, artifact.currentVersion, isStreaming]);

  // Auto-scroll streaming code view
  useEffect(() => {
    if (isStreaming && streamCodeRef.current) {
      streamCodeRef.current.scrollTop = streamCodeRef.current.scrollHeight;
    }
  }, [code, isStreaming]);

  // Run React preview
  const runReactPreview = useCallback((src) => {
    setPreviewRendered(false);
    setPreviewError(null);
    renderedRef.current = false;

    const html = buildPreviewHTML(src);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    if (iframeRef.current) iframeRef.current.src = url;

    const handler = (e) => {
      if (e.data?.type === "preview-ok") {
        renderedRef.current = true;
        setPreviewRendered(true);
        window.removeEventListener("message", handler);
      }
      if (e.data?.type === "preview-err") {
        renderedRef.current = true;
        setPreviewError(e.data.message);
        window.removeEventListener("message", handler);
      }
    };
    window.addEventListener("message", handler);
    setTimeout(() => {
      if (!renderedRef.current) {
        setPreviewRendered(true);
        window.removeEventListener("message", handler);
      }
    }, 8000);
  }, []);

  // When preview tab becomes active and we have a pending run, execute it
  useEffect(() => {
    if (activeTab === "preview" && pendingPreviewRef.current) {
      const src = pendingPreviewRef.current;
      pendingPreviewRef.current = null;
      setTimeout(() => runReactPreview(src), 100);
    }
  }, [activeTab, runReactPreview]);

  // Auto-run React preview when streaming finishes
  useEffect(() => {
    if (prevStreamingRef.current && !isStreaming && type === "react") {
      pendingPreviewRef.current = code;
      setTab("preview");
    }
    prevStreamingRef.current = isStreaming;
  }, [isStreaming, type, code, setTab]);

  const handleRun = useCallback(async () => {
    const src = isDirty ? editCode : code;
    setRunning(activeId, true);

    if (type === "react") {
      pendingPreviewRef.current = src;
      setTab("preview");
      setRunning(activeId, false);
      return;
    }

    setTab("output");
    const t = performance.now();
    let result;
    if (type === "browser") {
      result = await execInBrowser(src);
    } else if (type === "server") {
      try {
        const res = await fetch("/api/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: src, language: "python" }),
        });
        result = await res.json();
        result.elapsed = Math.round(performance.now() - t);
      } catch (err) {
        result = { stdout: "", stderr: `Execution failed: ${err.message}`, exitCode: 1, elapsed: 0 };
      }
    }
    setOutput(activeId, result);
  }, [activeId, code, editCode, isDirty, type, setRunning, setTab, setOutput]);

  const handleSaveEdit = () => {
    if (!isDirty) return;
    addVersion(activeId, editCode, "user");
    setIsDirty(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(isDirty ? editCode : code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = textareaRef.current;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      setEditCode(editCode.substring(0, start) + "  " + editCode.substring(end));
      setIsDirty(true);
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2; });
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleRun(); }
    if (e.key === "s" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleSaveEdit(); }
  };

  const totalVersions = artifact.versions.length;
  const versionNum = artifact.currentVersion + 1;
  const codeLines = code.split("\n");
  const lineCount = codeLines.length;

  return (
    <div className={`canvas-panel ${isStreaming ? "canvas-streaming" : ""}`}>
      {/* Header */}
      <div className="canvas-header">
        <div className="canvas-header-left">
          <span className="code-badge" style={{ background: meta.color, color: meta.textColor }}>{meta.label}</span>
          <span className="canvas-title">
            {isStreaming ? (
              <span className="streaming-title">
                <Sparkles size={14} className="sparkle-icon" />
                AI is writing code...
              </span>
            ) : artifact.title}
          </span>
        </div>
        <div className="canvas-header-right">
          {totalVersions > 1 && !isStreaming && (
            <div className="version-nav">
              <button className="version-btn" disabled={artifact.currentVersion === 0} onClick={() => setVersion(activeId, artifact.currentVersion - 1)}><ChevronLeft size={14} /></button>
              <span className="version-label">v{versionNum}/{totalVersions}</span>
              <button className="version-btn" disabled={artifact.currentVersion === totalVersions - 1} onClick={() => setVersion(activeId, artifact.currentVersion + 1)}><ChevronRight size={14} /></button>
            </div>
          )}
          <button className="icon-btn-sm" onClick={closeCanvas}><X size={16} /></button>
        </div>
      </div>

      {/* Streaming Progress Bar */}
      {isStreaming && <div className="stream-progress"><div className="stream-progress-bar" /></div>}

      {/* Tabs */}
      {!isStreaming && (
        <div className="canvas-tabs">
          <button className={`canvas-tab ${activeTab === "code" ? "active" : ""}`} onClick={() => setTab("code")}>Code</button>
          {type === "react" && (
            <button className={`canvas-tab ${activeTab === "preview" ? "active" : ""}`} onClick={() => setTab("preview")}>Preview</button>
          )}
          <button className={`canvas-tab ${activeTab === "output" ? "active" : ""}`} onClick={() => setTab("output")}>Output</button>
        </div>
      )}

      {/* Body */}
      <div className="canvas-body">
        {/* ===== STREAMING VIEW ===== */}
        {isStreaming && (
          <div className="stream-view">
            <div className="stream-code-wrap" ref={streamCodeRef}>
              <div className="stream-line-numbers">
                {codeLines.map((_, i) => (
                  <span key={i} className="stream-line-num">{i + 1}</span>
                ))}
              </div>
              <pre className="stream-code">
                <code>{code}</code>
                <span className="typing-cursor" />
              </pre>
            </div>
            <div className="stream-footer">
              <div className="stream-stats">
                <span className="stream-stat">{lineCount} lines</span>
                <span className="stream-stat-dot" />
                <span className="stream-stat">{code.length} chars</span>
              </div>
              <div className="stream-badge">
                <span className="stream-dot" />
                Streaming
              </div>
            </div>
          </div>
        )}

        {/* ===== CODE TAB ===== */}
        {!isStreaming && activeTab === "code" && (
          <div className="canvas-code-wrap">
            <div className="canvas-code-toolbar">
              <button className="icon-btn-sm" onClick={handleCopy}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>
              {isDirty && (
                <button className="canvas-save-btn" onClick={handleSaveEdit}>
                  <Save size={13} /> Save as v{totalVersions + 1}
                </button>
              )}
              <button className="run-btn" onClick={handleRun} disabled={artifact.isRunning}>
                {artifact.isRunning ? <><Loader size={13} className="spin" /> Running...</> : <><Play size={13} /> Run</>}
              </button>
            </div>
            <textarea
              ref={textareaRef}
              className="canvas-editor"
              value={editCode}
              onChange={(e) => { setEditCode(e.target.value); setIsDirty(true); }}
              onKeyDown={handleKeyDown}
              spellCheck={false}
            />
          </div>
        )}

        {/* ===== PREVIEW TAB ===== */}
        {!isStreaming && activeTab === "preview" && type === "react" && (
          <div className="canvas-preview-wrap">
            {previewError && (
              <div className="preview-error">
                <strong>Render Error</strong>
                <pre>{previewError}</pre>
              </div>
            )}
            <iframe
              ref={iframeRef}
              className="canvas-preview-frame"
              sandbox="allow-scripts allow-same-origin"
              title="React Preview"
            />
          </div>
        )}

        {/* ===== OUTPUT TAB ===== */}
        {!isStreaming && activeTab === "output" && (
          <div className="canvas-output-wrap">
            {artifact.isRunning && (
              <div className="canvas-output-loading">
                <div className="run-animation">
                  <div className="run-ring" />
                  <Play size={16} />
                </div>
                <span>Executing in {type === "server" ? "Docker container" : "browser sandbox"}...</span>
              </div>
            )}
            {!artifact.isRunning && !artifact.output && (
              <div className="canvas-output-empty">
                <Play size={20} strokeWidth={1.5} />
                <span>Click <strong>Run</strong> to execute</span>
                <span className="output-shortcut">or press Cmd+Enter</span>
              </div>
            )}
            {artifact.output && (
              <div className="canvas-output">
                <div className={`output-bar ${artifact.output.stderr && !artifact.output.stdout ? "output-err" : "output-ok"}`}>
                  <div className="output-bar-inner">
                    {!artifact.output.stderr
                      ? <><CheckCircle size={13} /> Output</>
                      : <><XCircle size={13} /> {artifact.output.stdout ? "Output (with errors)" : "Error"}</>
                    }
                    {artifact.output.elapsed != null && <span className="output-ms">{artifact.output.elapsed}ms</span>}
                  </div>
                </div>
                <pre className="output-body">
                  {artifact.output.stdout && <span>{artifact.output.stdout}</span>}
                  {artifact.output.stderr && <span className="stderr">{artifact.output.stderr}</span>}
                  {!artifact.output.stdout && !artifact.output.stderr && <span className="muted">(no output)</span>}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
