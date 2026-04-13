import React, { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import ArtifactReference from "./ArtifactReference.jsx";
import { useArtifacts } from "../context/ArtifactContext.jsx";
import { isExecutable } from "../utils/artifactUtils.js";
import { User, Bot } from "lucide-react";

export default function ChatMessage({ message, isStreaming }) {
  const isUser = message.role === "user";
  const { artifacts, order } = useArtifacts();

  // Build a map of code content -> artifact id for lookups
  const codeToArtifactId = useMemo(() => {
    const map = {};
    for (const id of order) {
      const art = artifacts[id];
      if (art) {
        for (const v of art.versions) {
          map[v.code] = id;
        }
      }
    }
    return map;
  }, [artifacts, order]);

  return (
    <div className={`msg ${isUser ? "msg-user" : "msg-ai"}`}>
      <div className={`avatar ${isUser ? "avatar-user" : "avatar-ai"}`}>
        {isUser ? <User size={16} /> : <Bot size={16} />}
      </div>
      <div className="msg-body">
        <div className="msg-role">{isUser ? "You" : "Assistant"}</div>
        <div className="msg-content">
          <ReactMarkdown components={{
            code({ node, inline, className, children, ...props }) {
              const match = /language-(\w+)/.exec(className || "");
              const lang = match ? match[1].toLowerCase() : null;
              const code = String(children).replace(/\n$/, "");

              if (inline || !lang) return <code className="inline-code" {...props}>{children}</code>;

              // Executable code -> show compact artifact reference
              if (isExecutable(lang)) {
                const artifactId = codeToArtifactId[code];
                if (artifactId) {
                  return <ArtifactReference artifactId={artifactId} />;
                }
                // Fallback: code block detected but artifact not yet created (streaming)
                return (
                  <div className="artifact-ref artifact-ref-pending">
                    <div className="artifact-ref-icon"><Bot size={18} /></div>
                    <div className="artifact-ref-info">
                      <div className="artifact-ref-title">Generating code...</div>
                      <div className="artifact-ref-meta">
                        <span className="artifact-ref-badge" style={{ background: "#888", color: "#fff" }}>{lang.toUpperCase()}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              // Non-executable (json, bash, etc.) -> static code block
              return (
                <pre className="code-static">
                  <div className="code-bar"><span className="code-lang">{lang}</span></div>
                  <code>{code}</code>
                </pre>
              );
            }
          }}>
            {message.content}
          </ReactMarkdown>
          {isStreaming && <span className="cursor">|</span>}
        </div>
      </div>
    </div>
  );
}
