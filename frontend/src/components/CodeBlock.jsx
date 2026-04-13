import React, { useState, useRef, useEffect } from "react";
import { Play, Loader, CheckCircle, XCircle, Copy, Check } from "lucide-react";

// Shared iframe sandbox for JS execution
const SANDBOX_HTML = `<!DOCTYPE html><html><head><script>
window.addEventListener("message",async e=>{
  if(e.data?.type!=="exec")return;
  const L=[];const ol=console.log,oe=console.error,ow=console.warn;
  console.log=(...a)=>L.push(a.map(v=>typeof v==="object"?JSON.stringify(v,null,2):String(v)).join(" "));
  console.error=(...a)=>L.push("ERROR: "+a.map(String).join(" "));
  console.warn=(...a)=>L.push("WARN: "+a.map(String).join(" "));
  let err=null;const t=performance.now();
  try{const r=new Function(e.data.code)();if(r!==undefined)L.push(String(r));}
  catch(x){err=x.message;}
  const ms=Math.round(performance.now()-t);
  console.log=ol;console.error=oe;console.warn=ow;
  parent.postMessage({type:"result",id:e.data.id,stdout:L.join("\\n"),stderr:err||"",elapsed:ms},"*");
});
<\/script></head><body></body></html>`;

let sandboxFrame = null;
const pending = {};

function getSandbox() {
  if (sandboxFrame) return sandboxFrame;
  sandboxFrame = document.createElement("iframe");
  sandboxFrame.sandbox = "allow-scripts";
  sandboxFrame.style.display = "none";
  sandboxFrame.srcdoc = SANDBOX_HTML;
  document.body.appendChild(sandboxFrame);
  window.addEventListener("message", e => {
    if (e.data?.type === "result" && pending[e.data.id]) {
      pending[e.data.id](e.data);
      delete pending[e.data.id];
    }
  });
  return sandboxFrame;
}

function execInBrowser(code) {
  return new Promise(resolve => {
    const id = Math.random().toString(36).slice(2);
    pending[id] = resolve;
    setTimeout(() => { if (pending[id]) { pending[id]({ stdout: "", stderr: "Timed out (10s)", elapsed: 10000 }); delete pending[id]; } }, 10000);
    getSandbox().contentWindow?.postMessage({ type: "exec", code, id }, "*");
  });
}

const LANG_META = {
  javascript: { label: "JavaScript", color: "#f7df1e", textColor: "#000" },
  js: { label: "JavaScript", color: "#f7df1e", textColor: "#000" },
  typescript: { label: "TypeScript", color: "#3178c6", textColor: "#fff" },
  ts: { label: "TypeScript", color: "#3178c6", textColor: "#fff" },
  python: { label: "Python", color: "#3776ab", textColor: "#fff" },
  py: { label: "Python", color: "#3776ab", textColor: "#fff" },
};

export default function CodeBlock({ code, language, execMode, executePython }) {
  const [output, setOutput] = useState(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const meta = LANG_META[language] || { label: language, color: "#888", textColor: "#fff" };

  const handleRun = async () => {
    setRunning(true);
    setOutput(null);
    const t = performance.now();
    let result;
    if (execMode === "browser") {
      result = await execInBrowser(code);
    } else {
      result = await executePython(code);
      result.elapsed = Math.round(performance.now() - t);
    }
    setOutput(result);
    setRunning(false);
  };

  const handleCopy = () => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  const execIcon = execMode === "browser" ? "🌐" : "🐳";
  const execLabel = execMode === "browser" ? "Browser" : "Docker";

  return (
    <div className="codeblock">
      <div className="code-bar">
        <span className="code-badge" style={{ background: meta.color, color: meta.textColor }}>{meta.label}</span>
        <span className="code-exec-label">{execIcon} {execLabel}</span>
        <div className="code-actions">
          <button className="icon-btn-sm" onClick={handleCopy}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>
          <button className="run-btn" onClick={handleRun} disabled={running}>
            {running ? <><Loader size={13} className="spin" /> Running...</> : <><Play size={13} /> Run</>}
          </button>
        </div>
      </div>
      <pre className="code-body"><code>{code}</code></pre>
      {output && (
        <div className={`output ${output.exitCode === 0 || !output.stderr ? "output-ok" : "output-err"}`}>
          <div className="output-bar">
            {!output.stderr ? <><CheckCircle size={13} /> Output</> : <><XCircle size={13} /> Error</>}
            <span className="output-ms">{output.elapsed}ms</span>
          </div>
          <pre className="output-body">
            {output.stdout && <span>{output.stdout}</span>}
            {output.stderr && <span className="stderr">{output.stderr}</span>}
            {!output.stdout && !output.stderr && <span className="muted">(no output)</span>}
          </pre>
        </div>
      )}
    </div>
  );
}
