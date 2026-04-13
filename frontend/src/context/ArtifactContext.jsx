import React, { createContext, useContext, useReducer, useCallback } from "react";

const ArtifactContext = createContext(null);

const initialState = {
  artifacts: {},
  order: [],
  activeId: null,
  canvasOpen: false,
  activeTab: "code",
};

let nextId = 1;

function reducer(state, action) {
  switch (action.type) {
    case "CREATE_ARTIFACT": {
      const id = action.id || `artifact-${nextId++}`;
      const artifact = {
        id,
        title: action.title,
        language: action.language,
        versions: [{ code: action.code, timestamp: Date.now(), source: "ai" }],
        currentVersion: 0,
        output: null,
        isRunning: false,
        isStreaming: action.isStreaming || false,
        streamingCode: action.code || "",
      };
      return {
        ...state,
        artifacts: { ...state.artifacts, [id]: artifact },
        order: [...state.order, id],
        activeId: id,
        canvasOpen: true,
        activeTab: "code",
      };
    }
    case "UPDATE_STREAMING": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      const versions = [...art.versions];
      versions[versions.length - 1] = { ...versions[versions.length - 1], code: action.code };
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: { ...art, versions, streamingCode: action.code },
        },
      };
    }
    case "FINISH_STREAMING": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      const versions = [...art.versions];
      versions[versions.length - 1] = { ...versions[versions.length - 1], code: action.code };
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: {
            ...art,
            versions,
            streamingCode: "",
            isStreaming: false,
            title: action.title || art.title,
          },
        },
      };
    }
    case "ADD_VERSION": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      const newVersions = [...art.versions, { code: action.code, timestamp: Date.now(), source: action.source || "ai" }];
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: {
            ...art,
            versions: newVersions,
            currentVersion: newVersions.length - 1,
            output: null,
            isStreaming: action.isStreaming || false,
            streamingCode: action.isStreaming ? action.code : "",
          },
        },
        activeId: action.id,
        canvasOpen: true,
        activeTab: "code",
      };
    }
    case "SET_VERSION": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: { ...art, currentVersion: action.version },
        },
      };
    }
    case "SET_ACTIVE":
      return { ...state, activeId: action.id, canvasOpen: true };
    case "SET_TAB":
      return { ...state, activeTab: action.tab };
    case "TOGGLE_CANVAS":
      return { ...state, canvasOpen: !state.canvasOpen };
    case "CLOSE_CANVAS":
      return { ...state, canvasOpen: false };
    case "SET_OUTPUT": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: { ...art, output: action.output, isRunning: false },
        },
        activeTab: action.switchTab || state.activeTab,
      };
    }
    case "SET_RUNNING": {
      const art = state.artifacts[action.id];
      if (!art) return state;
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: { ...art, isRunning: action.running },
        },
      };
    }
    case "CLEAR":
      return { ...initialState };
    default:
      return state;
  }
}

export function ArtifactProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const createArtifact = useCallback((title, language, code, isStreaming = false) => {
    const id = `artifact-${nextId++}`;
    dispatch({ type: "CREATE_ARTIFACT", id, title, language, code, isStreaming });
    return id;
  }, []);

  const updateStreaming = useCallback((id, code) => {
    dispatch({ type: "UPDATE_STREAMING", id, code });
  }, []);

  const finishStreaming = useCallback((id, code, title) => {
    dispatch({ type: "FINISH_STREAMING", id, code, title });
  }, []);

  const addVersion = useCallback((id, code, source = "ai", isStreaming = false) => {
    dispatch({ type: "ADD_VERSION", id, code, source, isStreaming });
  }, []);

  const setActive = useCallback((id) => dispatch({ type: "SET_ACTIVE", id }), []);
  const setTab = useCallback((tab) => dispatch({ type: "SET_TAB", tab }), []);
  const setVersion = useCallback((id, version) => dispatch({ type: "SET_VERSION", id, version }), []);
  const toggleCanvas = useCallback(() => dispatch({ type: "TOGGLE_CANVAS" }), []);
  const closeCanvas = useCallback(() => dispatch({ type: "CLOSE_CANVAS" }), []);
  const setOutput = useCallback((id, output, switchTab) => dispatch({ type: "SET_OUTPUT", id, output, switchTab }), []);
  const setRunning = useCallback((id, running) => dispatch({ type: "SET_RUNNING", id, running }), []);
  const clear = useCallback(() => { nextId = 1; dispatch({ type: "CLEAR" }); }, []);

  return (
    <ArtifactContext.Provider value={{
      ...state,
      createArtifact, updateStreaming, finishStreaming, addVersion,
      setActive, setTab, setVersion, toggleCanvas, closeCanvas,
      setOutput, setRunning, clear,
    }}>
      {children}
    </ArtifactContext.Provider>
  );
}

export function useArtifacts() {
  const ctx = useContext(ArtifactContext);
  if (!ctx) throw new Error("useArtifacts must be used within ArtifactProvider");
  return ctx;
}
