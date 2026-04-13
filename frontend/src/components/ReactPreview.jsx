import React, { useState, useRef, useCallback, useEffect } from "react";
import { Play, Loader, Copy, Check, Maximize2, Minimize2 } from "lucide-react";

function buildPreviewHTML(code) {
  let processedCode = code
    .replace(/export\s+default\s+/g, "")
    .replace(/import\s+.*?from\s+['"].*?['"];?\s*/g, "");

  const fnMatch = processedCode.match(/function\s+(\w+)/);
  const constMatch = processedCode.match(/(?:const|let|var)\s+(\w+)\s*=\s*\(?/);
  const componentName = fnMatch?.[1] || constMatch?.[1] || "App";

  // Encode the code as base64 to avoid template literal / script tag escaping issues
  const encodedCode = btoa(unescape(encodeURIComponent(processedCode)));
  const encodedName = btoa(componentName);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Inter',-apple-system,sans-serif;padding:16px;background:#fff;color:#1a1a1a}
    #error{color:#dc2626;padding:12px;font-family:monospace;font-size:13px;white-space:pre-wrap;display:none}
    #loading{display:flex;align-items:center;justify-content:center;height:60px;color:#94a3b8;font-size:13px;font-family:'Inter',sans-serif}
  </style>
</head>
<body>
  <div id="root"></div>
  <div id="error"></div>
  <div id="loading">Loading React...</div>

  <script>
    // Console capture
    const logs = [];
    const origLog = console.log, origErr = console.error, origWarn = console.warn;
    function send(type, args) {
      logs.push({type, text: args.map(a => typeof a === "object" ? JSON.stringify(a, null, 2) : String(a)).join(" ")});
      window.parent.postMessage({type: "browser-log", logs}, "*");
    }
    console.log = (...a) => { send("log", a); origLog(...a); };
    console.error = (...a) => { send("error", a); origErr(...a); };
    console.warn = (...a) => { send("warn", a); origWarn(...a); };

    // Load scripts sequentially
    function loadScript(src) {
      return new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Failed to load: " + src));
        document.head.appendChild(s);
      });
    }

    async function boot() {
      try {
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.2/babel.min.js");

        document.getElementById("loading").style.display = "none";

        // Decode the code from base64
        const code = decodeURIComponent(escape(atob("${encodedCode}")));
        const componentName = atob("${encodedName}");

        // Transpile with Babel
        const transpiled = Babel.transform(code, { presets: ["react"] }).code;

        // Execute and render
        const module = {};
        const fn = new Function("React", "ReactDOM", "module", transpiled);
        fn(React, ReactDOM, module);

        // Get the component - try the named component from scope
        let Component;
        try {
          Component = eval(componentName);
        } catch(e) {
          Component = module.exports || module.default;
        }

        if (!Component) throw new Error("Could not find component: " + componentName);

        const root = ReactDOM.createRoot(document.getElementById("root"));
        root.render(React.createElement(Component));
        window.parent.postMessage({type: "preview-ok"}, "*");
      } catch(err) {
        document.getElementById("loading").style.display = "none";
        document.getElementById("error").style.display = "block";
        document.getElementById("error").textContent = err.message;
        window.parent.postMessage({type: "preview-err", message: err.message}, "*");
      }
    }

    boot();
  <\/script>
</body>
</html>`;
}

export default function ReactPreview({ code, language }) {
  const [rendered, setRendered] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [logs, setLogs] = useState([]);
  const [showLogs, setShowLogs] = useState(false);
  const iframeRef = useRef(null);
  const renderedRef = useRef(false);

  const handleRun = useCallback(() => {
    setRendering(true);
    setError(null);
    setRendered(false);
    renderedRef.current = false;

    const html = buildPreviewHTML(code);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);

    if (iframeRef.current) {
      iframeRef.current.src = url;
    }

    const handler = (e) => {
      if (e.data?.type === "browser-log") {
        setLogs(e.data.logs);
      }
      if (e.data?.type === "preview-ok") {
        renderedRef.current = true;
        setRendered(true);
        setRendering(false);
        window.removeEventListener("message", handler);
      }
      if (e.data?.type === "preview-err") {
        renderedRef.current = true;
        setError(e.data.message);
        setRendering(false);
        window.removeEventListener("message", handler);
      }
    };
    window.addEventListener("message", handler);

    // Timeout fallback
    setTimeout(() => {
      if (!renderedRef.current) {
        setRendered(true);
        setRendering(false);
        window.removeEventListener("message", handler);
      }
    }, 8000);
  }, [code]);

  const handleCopy = () => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  useEffect(() => {
    handleRun();
  }, [code]);

  const label = language === "tsx" ? "TSX" : "JSX";

  return (
    <div className={`react-preview ${expanded ? "react-preview-expanded" : ""}`}>
      <div className="code-bar">
        <span className="code-badge" style={{ background: "#61dafb", color: "#000" }}>{label} • React</span>
        <span className="code-exec-label">Browser</span>
        <div className="code-actions">
          <button className="icon-btn-sm" onClick={handleCopy}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>
          {logs.length > 0 && (
            <button className="icon-btn-sm" onClick={() => setShowLogs(!showLogs)} style={{ color: showLogs ? "#0ea5e9" : undefined }}>
              <span style={{ fontSize: "11px", fontWeight: "600" }}>Logs ({logs.length})</span>
            </button>
          )}
          <button className="icon-btn-sm" onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button className="run-btn run-btn-react" onClick={handleRun} disabled={rendering}>
            {rendering ? <><Loader size={13} className="spin" /> Rendering...</> : <><Play size={13} /> Preview</>}
          </button>
        </div>
      </div>

      <div className="split-view">
        <div className="split-code">
          <pre className="code-body"><code>{code}</code></pre>
        </div>
        <div className="split-preview">
          {!rendered && !rendering && !error && (
            <div className="preview-placeholder">
              <Play size={24} strokeWidth={1.2} />
              <span>Click Preview to render</span>
            </div>
          )}
          {rendering && (
            <div className="preview-placeholder">
              <Loader size={24} className="spin" strokeWidth={1.2} />
              <span>Rendering component...</span>
            </div>
          )}
          {error && (
            <div className="preview-error">
              <strong>Render Error</strong>
              <pre>{error}</pre>
            </div>
          )}
          <iframe
            ref={iframeRef}
            className="preview-frame"
            sandbox="allow-scripts allow-same-origin"
            title="React Preview"
            style={{ display: rendered && !error ? "block" : "none" }}
          />
        </div>
      </div>

      {showLogs && logs.length > 0 && (
        <div className="browser-logs">
          <div className="logs-header">
            <span>Browser Console</span>
            <button className="icon-btn-sm" onClick={() => setShowLogs(false)}>x</button>
          </div>
          <div className="logs-body">
            {logs.map((log, i) => (
              <div key={i} className={`log-entry log-${log.type}`}>
                <span className="log-type">{log.type === "error" ? "E" : log.type === "warn" ? "W" : "I"}</span>
                <span className="log-text">{log.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
