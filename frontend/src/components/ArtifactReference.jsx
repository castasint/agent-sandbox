import React from "react";
import { FileCode, ExternalLink, Sparkles } from "lucide-react";
import { useArtifacts } from "../context/ArtifactContext.jsx";
import { classifyLanguage } from "../utils/artifactUtils.js";

const LANG_META = {
  javascript: { label: "JS", color: "#f7df1e", textColor: "#000" },
  js: { label: "JS", color: "#f7df1e", textColor: "#000" },
  typescript: { label: "TS", color: "#3178c6", textColor: "#fff" },
  ts: { label: "TS", color: "#3178c6", textColor: "#fff" },
  python: { label: "PY", color: "#3776ab", textColor: "#fff" },
  py: { label: "PY", color: "#3776ab", textColor: "#fff" },
  jsx: { label: "JSX", color: "#61dafb", textColor: "#000" },
  tsx: { label: "TSX", color: "#61dafb", textColor: "#000" },
};

export default function ArtifactReference({ artifactId }) {
  const { artifacts, setActive, setTab } = useArtifacts();
  const artifact = artifacts[artifactId];
  if (!artifact) return null;

  const meta = LANG_META[artifact.language] || { label: artifact.language, color: "#888", textColor: "#fff" };
  const type = classifyLanguage(artifact.language);
  const versionCount = artifact.versions.length;
  const execLabel = type === "server" ? "Docker" : "Browser";
  const isStreaming = artifact.isStreaming;

  const handleClick = () => {
    setActive(artifactId);
    setTab("code");
  };

  return (
    <div className={`artifact-ref ${isStreaming ? "artifact-ref-streaming" : ""}`} onClick={handleClick}>
      <div className={`artifact-ref-icon ${isStreaming ? "artifact-ref-icon-streaming" : ""}`}>
        {isStreaming ? <Sparkles size={18} /> : <FileCode size={18} />}
      </div>
      <div className="artifact-ref-info">
        <div className="artifact-ref-title">
          {isStreaming ? "AI is writing code..." : artifact.title}
        </div>
        <div className="artifact-ref-meta">
          <span className="artifact-ref-badge" style={{ background: meta.color, color: meta.textColor }}>{meta.label}</span>
          <span className="artifact-ref-exec">{execLabel}</span>
          {!isStreaming && versionCount > 1 && <span className="artifact-ref-version">v{versionCount}</span>}
          {isStreaming && (
            <span className="artifact-ref-streaming-label">
              <span className="stream-dot" />
              Streaming
            </span>
          )}
        </div>
      </div>
      <div className="artifact-ref-open">
        <ExternalLink size={14} />
      </div>
    </div>
  );
}
