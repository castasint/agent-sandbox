const BROWSER_LANGS = ["javascript", "js", "typescript", "ts"];
const REACT_LANGS = ["jsx", "tsx"];
const SERVER_LANGS = ["python", "py"];

export function classifyLanguage(lang) {
  if (!lang) return "static";
  const l = lang.toLowerCase();
  if (REACT_LANGS.includes(l)) return "react";
  if (BROWSER_LANGS.includes(l)) return "browser";
  if (SERVER_LANGS.includes(l)) return "server";
  return "static";
}

export function isExecutable(lang) {
  return classifyLanguage(lang) !== "static";
}

// Extract fully-closed fenced code blocks from markdown
export function extractCodeBlocks(markdown) {
  const blocks = [];
  const regex = /```(\w+)?\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = match[1] || null;
    const code = match[2].replace(/\n$/, "");
    if (lang && isExecutable(lang)) {
      blocks.push({ language: lang.toLowerCase(), code, index: match.index });
    }
  }
  return blocks;
}

// Heuristic title from code
export function detectTitle(code, language) {
  const type = classifyLanguage(language);
  if (type === "react") {
    const fnMatch = code.match(/function\s+(\w+)/);
    const constMatch = code.match(/(?:const|let|var)\s+(\w+)\s*=\s*\(?/);
    const name = fnMatch?.[1] || constMatch?.[1] || "Component";
    return name;
  }
  if (type === "browser") {
    const fnMatch = code.match(/function\s+(\w+)/);
    return fnMatch?.[1] || "Script";
  }
  if (type === "server") {
    const defMatch = code.match(/def\s+(\w+)/);
    return defMatch?.[1] || "Python Script";
  }
  return "Code";
}

// Build preview HTML for React components (shared between ReactPreview & Canvas)
export function buildPreviewHTML(code) {
  let processedCode = code
    .replace(/export\s+default\s+/g, "")
    .replace(/import\s+.*?from\s+['"].*?['"];?\s*/g, "");

  const fnMatch = processedCode.match(/function\s+(\w+)/);
  const constMatch = processedCode.match(/(?:const|let|var)\s+(\w+)\s*=\s*\(?/);
  const componentName = fnMatch?.[1] || constMatch?.[1] || "App";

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
    const logs=[];
    const oL=console.log,oE=console.error,oW=console.warn;
    function s(t,a){logs.push({type:t,text:a.map(v=>typeof v==="object"?JSON.stringify(v,null,2):String(v)).join(" ")});window.parent.postMessage({type:"browser-log",logs},"*");}
    console.log=(...a)=>{s("log",a);oL(...a)};
    console.error=(...a)=>{s("error",a);oE(...a)};
    console.warn=(...a)=>{s("warn",a);oW(...a)};
    function loadScript(src){return new Promise((r,j)=>{const s=document.createElement("script");s.src=src;s.onload=r;s.onerror=()=>j(new Error("Failed to load: "+src));document.head.appendChild(s);})}
    async function boot(){
      try{
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.2/babel.min.js");
        document.getElementById("loading").style.display="none";
        const code=decodeURIComponent(escape(atob("${encodedCode}")));
        const componentName=atob("${encodedName}");
        const transpiled=Babel.transform(code,{filename:"component.tsx",presets:["react","typescript"]}).code;
        // Wrap code so the component is returned, handling both function declarations and const arrows
        const wrapped=transpiled+"\\nreturn typeof "+componentName+"!=='undefined'?"+componentName+":null;";
        const factory=new Function("React","ReactDOM",wrapped);
        const Component=factory(React,ReactDOM);
        if(!Component)throw new Error("Could not find component: "+componentName);
        const root=ReactDOM.createRoot(document.getElementById("root"));
        root.render(React.createElement(Component));
        window.parent.postMessage({type:"preview-ok"},"*");
      }catch(err){
        document.getElementById("loading").style.display="none";
        document.getElementById("error").style.display="block";
        document.getElementById("error").textContent=err.message;
        window.parent.postMessage({type:"preview-err",message:err.message},"*");
      }
    }
    boot();
  <\/script>
</body>
</html>`;
}

// Browser sandbox for JS execution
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

export function execInBrowser(code) {
  return new Promise(resolve => {
    const id = Math.random().toString(36).slice(2);
    pending[id] = resolve;
    setTimeout(() => { if (pending[id]) { pending[id]({ stdout: "", stderr: "Timed out (10s)", elapsed: 10000 }); delete pending[id]; } }, 10000);
    getSandbox().contentWindow?.postMessage({ type: "exec", code, id }, "*");
  });
}
