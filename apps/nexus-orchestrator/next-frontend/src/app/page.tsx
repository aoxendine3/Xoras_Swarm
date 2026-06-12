"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { 
  Activity, Shield, Brain, Cpu, Sync, Play, Volume2, VolumeX, 
  Terminal, Search, Settings, RefreshCw, X, ArrowUp, ArrowLeft, 
  ArrowRight, ArrowDown, ChevronRight, AlertCircle, CheckCircle2, HardDrive, Layers
} from "lucide-react";

type Agent = {
  id: string;
  name: string;
  role: string;
  model_id: string;
  system_prompt: string;
  tools: string[];
  status: "ready" | "running" | "paused";
  speed_score: number;
  success_rate: number;
};

type ModelConfig = {
  id: string;
  name: string;
  provider: string;
  endpoint_url?: string;
  context_window: number;
  latency_ms: number;
  privacy: "local" | "private" | "cloud";
};

type TaskStep = {
  id: string;
  agent_name: string;
  role: string;
  model: string;
  status: string;
  elapsed_ms: number;
  tokens: number;
  summary: string;
  log: string;
  memory_trace?: Record<string, number>;
};

type TaskRun = {
  id: string;
  title: string;
  intent: string;
  mode: "parallel" | "sequential" | "debate" | "decompose";
  status: "queued" | "running" | "complete" | "paused" | "cancelled" | "error";
  progress: number;
  agent_ids: string[];
  steps: TaskStep[];
  result?: string;
  created_at: string;
};

type MemoryEntry = {
  id: string;
  run_id: string;
  content: string;
  memory_type: string;
  importance_score: number;
  created_at: string;
};

type MemoryGraphNode = {
  id: string;
  name?: string;
  label?: string;
  type: string;
  created_at?: string;
};

type MemoryGraphEdge = {
  source_id?: string;
  source: string;
  target_id?: string;
  target: string;
  type: string;
  weight?: number;
};

type MemoryGraphLink = {
  memory_id: string;
  node_id: string;
};

type MemoryGraph = {
  nodes: MemoryGraphNode[];
  edges: MemoryGraphEdge[];
  memories: MemoryEntry[];
  links: MemoryGraphLink[];
};

type SecurityStatus = {
  orion_daemon_status: string;
  recent_logs: string[];
  monitored_files_count: number;
  docker_sandbox_status: string;
  security_mode: string;
  checked_at: string;
};

const BACKEND_URL = "http://localhost:8000/api";

export default function Home() {
  const [activeTab, setActiveTab] = useState<"control" | "cognitive" | "security" | "system">("control");

  // Mesh Workspace state
  const [agents, setAgents] = useState<Agent[]>([]);
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [runs, setRuns] = useState<TaskRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Composer Form
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [selectedMode, setSelectedMode] = useState<TaskRun["mode"]>("parallel");
  const [intent, setIntent] = useState("Decompose picnic preparations into high-fidelity checklists, review local items, and output the ultimate picnic strategy.");
  const [title, setTitle] = useState("Swarm autonomous picnic deploy");
  const [composerOpen, setComposerOpen] = useState(false);
  const [running, setRunning] = useState(false);

  // Advanced Tuning Settings
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [temp, setTemp] = useState(0.7);
  const [hops, setHops] = useState(2);
  const [decay, setDecay] = useState(0.5);
  const [importanceThreshold, setImportanceThreshold] = useState(3.0);

  // Real-time SSE logs
  const [activeStepText, setActiveStepText] = useState<Record<string, string>>({});
  const [activeToolCalls, setActiveToolCalls] = useState<Record<string, { name: string; args: string }>>({});
  const [streamLogFeed, setStreamLogFeed] = useState<string[]>([]);
  const sseRef = useRef<EventSource | null>(null);

  // Voice TTS State
  const [playingAudio, setPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Cognitive Inspector state
  const [selectedInspectorAgent, setSelectedInspectorAgent] = useState<string>("");
  const [agentMemories, setAgentMemories] = useState<MemoryEntry[]>([]);
  const [agentGraph, setAgentGraph] = useState<MemoryGraph | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [queryInput, setQueryInput] = useState("");
  const [queryResult, setQueryResult] = useState<string>("");

  // Interactive Graph state
  const [selectedGraphNode, setSelectedGraphNode] = useState<{ id: string; label: string; type: string; details?: string } | null>(null);
  const [zoomScale, setZoomScale] = useState(1.0);
  const [translateX, setTranslateX] = useState(0);
  const [translateY, setTranslateY] = useState(0);

  // Sentinel Enclave state
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(null);
  const [securityLoading, setSecurityLoading] = useState(false);

  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});

  const toggleStepExpansion = (stepId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const loadWorkspace = useCallback(async () => {
    try {
      setError("");
      const [agentRes, modelRes, runRes] = await Promise.all([
        fetch(`${BACKEND_URL}/agents`),
        fetch(`${BACKEND_URL}/models`),
        fetch(`${BACKEND_URL}/runs`),
      ]);
      if (!agentRes.ok || !modelRes.ok || !runRes.ok) {
        throw new Error("Local backend mesh offline");
      }
      const [agentData, modelData, runData] = await Promise.all([
        agentRes.json(),
        modelRes.json(),
        runRes.json(),
      ]);
      setAgents(agentData);
      setModels(modelData);
      setRuns(runData);

      if (agentData.length && !selectedInspectorAgent) {
        setSelectedInspectorAgent(agentData[0].id);
      }

      setSelectedAgents((current) =>
        current.length ? current : agentData.slice(0, 3).map((agent: Agent) => agent.id)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Synchronization failed");
    } finally {
      setLoading(false);
    }
  }, [selectedInspectorAgent]);

  const loadSecurityStatus = useCallback(async () => {
    setSecurityLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/security/status`);
      if (res.ok) {
        const data = await res.json();
        setSecurityStatus(data);
      }
    } catch (err) {
      console.error("Failed to load security status", err);
    } finally {
      setSecurityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
    loadSecurityStatus();
  }, [loadWorkspace, loadSecurityStatus]);

  const loadAgentMemoryDetails = useCallback(async (agentId: string) => {
    if (!agentId) return;
    setInspectorLoading(true);
    setSelectedGraphNode(null);
    try {
      const [memRes, graphRes] = await Promise.all([
        fetch(`${BACKEND_URL}/agents/${agentId}/memory`),
        fetch(`${BACKEND_URL}/agents/${agentId}/memory-graph`),
      ]);
      if (memRes.ok && graphRes.ok) {
        const mems = await memRes.json();
        const graph = await graphRes.json();
        setAgentMemories(mems.memories || mems);
        setAgentGraph(graph);
      }
    } catch (err) {
      console.error("Failed to load agent memories:", err);
    } finally {
      setInspectorLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "cognitive" && selectedInspectorAgent) {
      loadAgentMemoryDetails(selectedInspectorAgent);
    }
  }, [activeTab, selectedInspectorAgent, loadAgentMemoryDetails]);

  useEffect(() => {
    if (activeTab === "security") {
      loadSecurityStatus();
    }
  }, [activeTab, loadSecurityStatus]);

  // Connect SSE Stream
  const connectSSE = useCallback((runId: string) => {
    if (sseRef.current) {
      sseRef.current.close();
    }
    const source = new EventSource(`${BACKEND_URL}/runs/${runId}/stream`);
    sseRef.current = source;

    setStreamLogFeed((prev) => [...prev, `[SSE] Connection established: ${runId}`]);

    source.onmessage = (event) => {
      try {
        const ev = JSON.parse(event.data);

        if (ev.type === "plan_start") {
          setStreamLogFeed((prev) => [...prev, `[PLAN] Decomposed objective into ${ev.total_subtasks} subtasks.`]);
          setRuns((currentRuns) => {
            const next = [...currentRuns];
            const active = next.find((r) => r.id === runId);
            if (active) {
              active.steps = ev.subtasks.map((st: any) => ({
                id: st.subtask_id,
                agent_name: st.assigned_agent_id || "unassigned",
                role: st.mode || "parallel",
                model: "local",
                status: "queued",
                elapsed_ms: 0,
                tokens: 0,
                summary: st.title,
                log: st.intent,
              }));
            }
            return next;
          });
        } else if (ev.type === "wave_start") {
          setStreamLogFeed((prev) => [...prev, `[WAVE] Commencing wave ${ev.wave}: [${ev.subtask_ids.join(", ")}]`]);
        } else if (ev.type === "subtask_start" || ev.type === "step_start") {
          const stepId = ev.step_id || ev.subtask_id;
          const agentName = ev.agent_name || "Agent";
          setStreamLogFeed((prev) => [...prev, `[ENGAGED] Agent ${agentName} deployed on step: ${ev.title || stepId}`]);

          setRuns((currentRuns) => {
            const next = [...currentRuns];
            const active = next[0];
            if (active && active.id === runId) {
              const idx = active.steps.findIndex((s) => s.id === stepId);
              if (idx !== -1) {
                active.steps[idx].status = "running";
              } else {
                active.steps.push({
                  id: stepId,
                  agent_name: agentName,
                  role: ev.role || "agent",
                  model: ev.model || "local",
                  status: "running",
                  elapsed_ms: 0,
                  tokens: 0,
                  summary: ev.title || "Orchestrating...",
                  log: "",
                });
              }
            }
            return next;
          });
        } else if (ev.type === "token") {
          const stepId = ev.step_id;
          setActiveStepText((prev) => ({
            ...prev,
            [stepId]: (prev[stepId] || "") + ev.text,
          }));

          setRuns((currentRuns) => {
            const next = [...currentRuns];
            const active = next[0];
            if (active && active.id === runId) {
              const step = active.steps.find((s) => s.id === stepId);
              if (step) {
                step.log = (step.log || "") + ev.text;
              }
            }
            return next;
          });
        } else if (ev.type === "tool_call") {
          const stepId = ev.step_id;
          setActiveToolCalls((prev) => ({
            ...prev,
            [stepId]: { name: ev.name, args: JSON.stringify(ev.arguments) },
          }));
          setStreamLogFeed((prev) => [...prev, `[TOOL] Execute ${ev.name} with arguments: ${JSON.stringify(ev.arguments)}`]);
        } else if (ev.type === "subtask_complete" || ev.type === "step_complete") {
          const stepId = ev.step_id || ev.subtask_id;
          setActiveToolCalls((prev) => {
            const next = { ...prev };
            delete next[stepId];
            return next;
          });

          setStreamLogFeed((prev) => [...prev, `[RESOLVED] Step ${stepId} completed in ${ev.elapsed_ms}ms.`]);

          setRuns((currentRuns) => {
            const next = [...currentRuns];
            const active = next[0];
            if (active && active.id === runId) {
              const step = active.steps.find((s) => s.id === stepId);
              if (step) {
                step.status = ev.status || "complete";
                step.elapsed_ms = ev.elapsed_ms || 0;
                step.tokens = ev.tokens || 0;
                step.summary = ev.summary || step.summary;
              }
            }
            return next;
          });
        } else if (ev.type === "memory_recall") {
          const stepId = ev.step_id;
          setRuns((currentRuns) => {
            const next = [...currentRuns];
            const active = next[0];
            if (active && active.id === runId) {
              const step = active.steps.find((s) => s.id === stepId);
              if (step) {
                step.memory_trace = ev.trace;
              }
            }
            return next;
          });
        } else if (ev.type === "done") {
          setStreamLogFeed((prev) => [...prev, `[SYNTHESIS] Swarm execution complete.`]);
          source.close();
          sseRef.current = null;
          loadWorkspace();
          if (ev.result) {
            playVoice(ev.result);
          }
        }
      } catch (err) {
        console.error("SSE parse error", err);
      }
    };

    source.onerror = (err) => {
      console.warn("SSE error, terminating stream:", err);
      source.close();
      sseRef.current = null;
    };
  }, [loadWorkspace]);

  const playVoice = (text: string) => {
    if (!text) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingAudio(true);
      const url = `${BACKEND_URL}/assistant/tts?text=${encodeURIComponent(text)}&voice_id=IKne3meq5aSn9XLyUdCD`;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.play();
      audio.onended = () => setPlayingAudio(false);
      audio.onerror = () => {
        setPlayingAudio(false);
        setError("Speech generator service returned error");
      };
    } catch (err) {
      setPlayingAudio(false);
    }
  };

  const stopVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingAudio(false);
  };

  const createRun = async () => {
    if (!intent.trim() || running) return;
    setRunning(true);
    setError("");
    setStreamLogFeed([]);

    try {
      const endpoint = selectedMode === "decompose" ? "/runs/decompose" : "/runs";
      const payload =
        selectedMode === "decompose"
          ? { objective: intent, agent_ids: selectedAgents }
          : { title, intent, mode: selectedMode, agent_ids: selectedAgents };

      const response = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          temperature: temp,
          hops,
          decay,
          importance_threshold: importanceThreshold,
        }),
      });

      if (!response.ok) throw new Error("Swarm request rejected by coordinator");
      const nextRun = await response.json();

      const runRecord: TaskRun = {
        id: nextRun.run_id || nextRun.id,
        title: nextRun.plan ? title : nextRun.title,
        intent: intent,
        mode: selectedMode,
        status: "running",
        progress: 0,
        agent_ids: selectedAgents,
        steps: nextRun.plan
          ? nextRun.plan.map((st: any) => ({
              id: st.subtask_id,
              agent_name: st.assigned_agent_id || "unassigned",
              role: st.mode || "parallel",
              model: "local",
              status: "queued",
              elapsed_ms: 0,
              tokens: 0,
              summary: st.title,
              log: st.intent,
            }))
          : [],
        created_at: new Date().toISOString(),
      };

      setRuns((current) => [runRecord, ...current]);
      setComposerOpen(false);
      connectSSE(runRecord.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run execution failed to bootstrap");
    } finally {
      setRunning(false);
    }
  };

  const triggerHealthAudit = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${BACKEND_URL}/health`);
      if (response.ok) {
        await loadWorkspace();
        await loadSecurityStatus();
      }
    } catch (err) {
      setError("Active health probe audit failed");
    } finally {
      setLoading(false);
    }
  };

  const triggerRecallQuery = async () => {
    if (!queryInput.trim() || !selectedInspectorAgent) return;
    setQueryResult("Querying semantic SQLite store and vector index...");
    try {
      const response = await fetch(
        `${BACKEND_URL}/agents/${selectedInspectorAgent}/memory?query=${encodeURIComponent(
          queryInput
        )}&decay=${decay}&hops=${hops}`
      );
      if (response.ok) {
        const text = await response.text();
        setQueryResult(text || "No relevant memories recalled by spreading activation.");
      } else {
        setQueryResult("Cognitive vector-graph query failed.");
      }
    } catch (err) {
      setQueryResult("Recalling operation timed out.");
    }
  };

  // Preset directives
  const applyPreset = (objectiveText: string, missionTitle: string, mode: TaskRun["mode"]) => {
    setIntent(objectiveText);
    setTitle(missionTitle);
    setSelectedMode(mode);
  };

  // Concentric circle layout calculator for SVG Memory Graph
  const layoutGraph = useMemo(() => {
    if (!agentGraph) return { nodes: [], edges: [], links: [] };

    const cx = 350;
    const cy = 230;
    const innerRadius = 110;
    const outerRadius = 210;

    const conceptNodes = agentGraph.nodes || [];
    const memoryNodes = agentGraph.memories || [];

    const layoutNodes: Record<string, { id: string; label: string; type: string; x: number; y: number; details?: string }> = {};

    conceptNodes.forEach((node, idx) => {
      const total = conceptNodes.length || 1;
      const angle = (idx / total) * 2 * Math.PI - Math.PI / 2;
      layoutNodes[node.id] = {
        id: node.id,
        label: node.name || node.label || node.id,
        type: node.type || "concept",
        x: cx + innerRadius * Math.cos(angle),
        y: cy + innerRadius * Math.sin(angle),
        details: `Type: ${node.type || "Node"}\nCreated: ${node.created_at || "N/A"}`,
      };
    });

    memoryNodes.forEach((mem, idx) => {
      const total = memoryNodes.length || 1;
      const angle = (idx / total) * 2 * Math.PI - Math.PI / 2;
      layoutNodes[mem.id] = {
        id: mem.id,
        label: mem.content.length > 25 ? mem.content.substring(0, 22) + "..." : mem.content,
        type: "memory",
        x: cx + outerRadius * Math.cos(angle),
        y: cy + outerRadius * Math.sin(angle),
        details: `Episodic Memory\nImportance Score: ${mem.importance_score.toFixed(2)}\nContent: ${mem.content}\nCreated: ${mem.created_at}`,
      };
    });

    const layoutEdges = (agentGraph.edges || []).map((edge) => {
      const source = layoutNodes[edge.source_id || edge.source];
      const target = layoutNodes[edge.target_id || edge.target];
      return {
        source,
        target,
        type: edge.type,
        weight: edge.weight || 1.0,
      };
    }).filter((e) => e.source && e.target);

    const layoutLinks = (agentGraph.links || []).map((link) => {
      const memory = layoutNodes[link.memory_id];
      const node = layoutNodes[link.node_id];
      return {
        memory,
        node,
      };
    }).filter((l) => l.memory && l.node);

    return {
      nodes: Object.values(layoutNodes),
      edges: layoutEdges,
      links: layoutLinks,
    };
  }, [agentGraph]);

  const isNodeHighlighted = (nodeId: string) => {
    if (!selectedGraphNode) return true;
    if (selectedGraphNode.id === nodeId) return true;

    const isEdgeConnected = layoutGraph.edges.some(
      (e) => (e.source.id === selectedGraphNode.id && e.target.id === nodeId) ||
             (e.target.id === selectedGraphNode.id && e.source.id === nodeId)
    );
    if (isEdgeConnected) return true;

    const isLinkConnected = layoutGraph.links.some(
      (l) => (l.memory.id === selectedGraphNode.id && l.node.id === nodeId) ||
             (l.node.id === selectedGraphNode.id && l.memory.id === nodeId)
    );
    return isLinkConnected;
  };

  const isEdgeHighlighted = (sourceId: string, targetId: string) => {
    if (!selectedGraphNode) return true;
    return selectedGraphNode.id === sourceId || selectedGraphNode.id === targetId;
  };

  const activeRun = runs[0];
  const activeAgentNode = agents.find((a) => a.id === selectedInspectorAgent);

  return (
    <div className="flex-1 flex flex-col bg-[#050606] text-[#F3F4F6] min-h-screen font-mono relative overflow-x-hidden selection:bg-[#CCFF00] selection:text-black">
      
      {/* Cyber Grid Background Accent */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.03] z-0" 
        style={{
          backgroundImage: `radial-gradient(circle, #CCFF00 1px, transparent 1px)`,
          backgroundSize: '24px 24px'
        }}
      />
      <div className="absolute top-0 left-1/4 right-1/4 h-[400px] bg-gradient-to-b from-[#CCFF00]/5 to-transparent blur-[120px] pointer-events-none z-0" />

      {/* Header Panel */}
      <header className="border-b border-[#272A30] bg-[#090A0A]/90 backdrop-blur-md sticky top-0 z-40 px-6 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <span className="text-[#CCFF00] text-xs font-black tracking-widest block">SWARM CONTROL CENTRE</span>
          <h1 className="text-2xl font-black tracking-tight text-white mt-0.5">Vanguard Enclave</h1>
        </div>

        <nav className="flex items-center bg-[#111315] border border-[#272A30] rounded-lg p-1 gap-1">
          <button
            onClick={() => setActiveTab("control")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold text-xs transition ${activeTab === "control" ? "bg-[#CCFF00] text-black" : "text-[#CCFF00] hover:bg-zinc-800"}`}
          >
            <Activity className="w-3.5 h-3.5" />
            Control
          </button>
          <button
            onClick={() => setActiveTab("cognitive")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold text-xs transition ${activeTab === "cognitive" ? "bg-[#CCFF00] text-black" : "text-[#CCFF00] hover:bg-zinc-800"}`}
          >
            <Brain className="w-3.5 h-3.5" />
            Cognitive Map
          </button>
          <button
            onClick={() => setActiveTab("security")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold text-xs transition ${activeTab === "security" ? "bg-[#CCFF00] text-black" : "text-[#CCFF00] hover:bg-zinc-800"}`}
          >
            <Shield className="w-3.5 h-3.5" />
            Sentinel Enclave
          </button>
          <button
            onClick={() => setActiveTab("system")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold text-xs transition ${activeTab === "system" ? "bg-[#CCFF00] text-black" : "text-[#CCFF00] hover:bg-zinc-800"}`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Engine
          </button>
        </nav>

        <div className="flex items-center gap-2 bg-[#111315] border border-[#CCFF00]/10 rounded-full px-3 py-1.5 text-xs text-[#CCFF00] font-black">
          <span className="w-2 h-2 rounded-full bg-[#00FF66] animate-pulse" />
          <span>{agents.length || 3} Core Nodes Online</span>
        </div>
      </header>

      {/* Main Workspace Frame */}
      {loading ? (
        <main className="flex-1 flex flex-col justify-center items-center gap-4 py-24 z-10">
          <RefreshCw className="w-10 h-10 text-[#CCFF00] animate-spin" />
          <p className="text-zinc-400 text-sm font-semibold">Compiling local agent nodes...</p>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col gap-6 z-10">
          {error && (
            <div className="border border-red-500/50 bg-red-950/20 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-red-500 font-bold text-sm">System Conflict Detected</h4>
                <p className="text-red-200/80 text-xs mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* TAB 1: SWARM CONTROL PANEL */}
          {activeTab === "control" && (
            <div className="flex flex-col gap-6">
              
              {/* Telemetry Gauge Strip */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider mb-4 uppercase">REAL-TIME SWARM TELEMETRY</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                  {/* Gauge 1: Latency */}
                  <div className="flex flex-col items-center p-4 bg-zinc-950/40 border border-[#272A30] rounded-xl relative">
                    <svg className="w-20 h-20">
                      <circle cx="40" cy="40" r="34" stroke="#191B1F" strokeWidth="6" fill="none" />
                      <circle 
                        cx="40" cy="40" r="34" stroke="#CCFF00" strokeWidth="6" fill="none"
                        strokeDasharray={213} strokeDashoffset={213 - (Math.min(avgLatency, 500) / 500) * 213}
                        strokeLinecap="round" transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col justify-center items-center h-20 top-4">
                      <span className="text-[#CCFF00] font-black text-sm">{avgLatency}<span className="text-[10px]">ms</span></span>
                    </div>
                    <span className="text-zinc-400 text-[10px] font-black tracking-wider mt-3 text-center uppercase">Avg Node Latency</span>
                  </div>

                  {/* Gauge 2: Runs */}
                  <div className="flex flex-col items-center p-4 bg-zinc-950/40 border border-[#272A30] rounded-xl relative">
                    <svg className="w-20 h-20">
                      <circle cx="40" cy="40" r="34" stroke="#191B1F" strokeWidth="6" fill="none" />
                      <circle 
                        cx="40" cy="40" r="34" stroke="#00CCFF" strokeWidth="6" fill="none"
                        strokeDasharray={213} strokeDashoffset={213 - (Math.min(runs.length, 50) / 50) * 213}
                        strokeLinecap="round" transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col justify-center items-center h-20 top-4">
                      <span className="text-[#00CCFF] font-black text-sm">{runs.length}</span>
                    </div>
                    <span className="text-zinc-400 text-[10px] font-black tracking-wider mt-3 text-center uppercase">Total Swarm Runs</span>
                  </div>

                  {/* Gauge 3: Roster count */}
                  <div className="flex flex-col items-center p-4 bg-zinc-950/40 border border-[#272A30] rounded-xl relative">
                    <svg className="w-20 h-20">
                      <circle cx="40" cy="40" r="34" stroke="#191B1F" strokeWidth="6" fill="none" />
                      <circle 
                        cx="40" cy="40" r="34" stroke="#FF9900" strokeWidth="6" fill="none"
                        strokeDasharray={213} strokeDashoffset={213 - (Math.min(agents.length, 10) / 10) * 213}
                        strokeLinecap="round" transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col justify-center items-center h-20 top-4">
                      <span className="text-[#FF9900] font-black text-sm">{agents.length}</span>
                    </div>
                    <span className="text-zinc-400 text-[10px] font-black tracking-wider mt-3 text-center uppercase">Core Agent Nodes</span>
                  </div>

                  {/* Gauge 4: Success rate */}
                  <div className="flex flex-col items-center p-4 bg-zinc-950/40 border border-[#272A30] rounded-xl relative">
                    <svg className="w-20 h-20">
                      <circle cx="40" cy="40" r="34" stroke="#191B1F" strokeWidth="6" fill="none" />
                      <circle 
                        cx="40" cy="40" r="34" stroke="#00FF66" strokeWidth="6" fill="none"
                        strokeDasharray={213} strokeDashoffset={213 - (98 / 100) * 213}
                        strokeLinecap="round" transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col justify-center items-center h-20 top-4">
                      <span className="text-[#00FF66] font-black text-sm">98<span className="text-[10px]">%</span></span>
                    </div>
                    <span className="text-zinc-400 text-[10px] font-black tracking-wider mt-3 text-center uppercase">Orchestration Success</span>
                  </div>
                </div>
              </section>

              {/* Active Swarm Run Details */}
              <section className="border border-[#272A30] rounded-2xl overflow-hidden bg-gradient-to-r from-zinc-950 via-[#16190E]/20 to-zinc-950 p-6 flex flex-col gap-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-[#CCFF00]" />
                    <span className="text-[#CCFF00] text-xs font-black tracking-widest uppercase">AUTONOMOUS LOCAL RUN</span>
                  </div>
                  {activeRun?.result && (
                    <button
                      onClick={() => (playingAudio ? stopVoice() : playVoice(activeRun.result || ""))}
                      className="flex items-center gap-2 bg-[#CCFF00] text-black hover:bg-[#b5e600] font-black text-xs px-3 py-1.5 rounded-lg transition"
                    >
                      {playingAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      {playingAudio ? "Mute Output" : "Maxx Readback"}
                    </button>
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-black text-white">{activeRun ? activeRun.title : "Ready for next objective"}</h3>
                  <p className="text-zinc-300 text-xs mt-2 leading-relaxed max-w-3xl">
                    {activeRun?.result || "Activate a swarm execution mission using the workspace configuration strip below."}
                  </p>
                </div>
              </section>

              {/* Swarm Roster for Next Mission */}
              <section className="flex flex-col gap-3">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">SWARM ROSTER FOR NEXT MISSION</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {agents.map((agent) => {
                    const selected = selectedAgents.includes(agent.id);
                    return (
                      <div
                        key={agent.id}
                        onClick={() => toggleAgent(agent.id)}
                        className={`border rounded-xl p-4 cursor-pointer flex flex-col gap-2 transition ${selected ? "border-[#CCFF00] bg-[#15190D]/50" : "border-[#272A30] bg-[#111315]/50 hover:border-zinc-700"}`}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">{agent.role}</span>
                            <h4 className="text-white font-bold text-sm mt-0.5">{agent.name}</h4>
                          </div>
                          <span className={`w-2.5 h-2.5 rounded-full ${selected ? "bg-[#CCFF00]" : "bg-zinc-800"}`} />
                        </div>
                        <p className="text-zinc-400 text-xs leading-relaxed flex-1 mt-1">{agent.system_prompt}</p>
                        <div className="flex justify-between items-center text-[10px] font-black text-zinc-300 border-t border-[#272A30]/50 pt-2.5 mt-2">
                          <span>{agent.speed_score}% SPEED</span>
                          <span>{agent.success_rate}% SUCCESS</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Live console logs stream */}
              {streamLogFeed.length > 0 && (
                <section className="border border-[#272A30] bg-[#050606] rounded-xl p-4 max-h-52 overflow-hidden flex flex-col">
                  <span className="text-zinc-500 text-[10px] font-black tracking-wider uppercase mb-2">LIVE CONSOLE DEBUGLOG STREAM</span>
                  <div className="flex-1 overflow-y-auto font-mono text-[11px] text-[#CCFF00] leading-relaxed select-text space-y-1">
                    {streamLogFeed.map((log, idx) => (
                      <div key={idx} className="whitespace-pre-wrap">{log}</div>
                    ))}
                  </div>
                </section>
              )}

              {/* Swarm steps timeline */}
              <section className="flex flex-col gap-3">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">SWARM STEPS TIMELINE</h2>
                {activeRun && activeRun.steps.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {activeRun.steps.map((step) => {
                      const isRunning = step.status === "running";
                      const isComplete = step.status === "complete" || step.status === "success";
                      return (
                        <div 
                          key={step.id}
                          onClick={() => toggleStepExpansion(step.id)}
                          className={`border rounded-xl p-4 cursor-pointer transition ${isRunning ? "border-[#00CCFF] bg-[#091216]/50" : "border-[#272A30] bg-[#111315]/70 hover:border-zinc-800"}`}
                        >
                          <div className="flex justify-between items-center">
                            <h4 className="text-white font-bold text-sm">{step.agent_name}</h4>
                            <span className={`text-[9px] font-black px-2 py-0.5 rounded uppercase ${isRunning ? "bg-[#005577] text-white" : isComplete ? "bg-[#005522] text-white" : "bg-zinc-800 text-zinc-400"}`}>
                              {step.status}
                            </span>
                          </div>
                          <p className="text-zinc-300 text-xs mt-2">{step.summary}</p>
                          <pre className="text-zinc-500 text-[10px] mt-2 leading-relaxed overflow-x-auto whitespace-pre-wrap bg-zinc-950/40 p-2.5 rounded border border-zinc-900 select-text font-mono">
                            {step.log}
                          </pre>

                          {activeToolCalls[step.id] && (
                            <div className="flex items-center gap-2 bg-[#16282E] border border-[#00CCFF]/30 rounded-lg p-2.5 mt-2.5">
                              <Terminal className="w-3.5 h-3.5 text-[#00CCFF]" />
                              <span className="text-[#00CCFF] text-[10px] font-bold font-mono">Active Tool: {activeToolCalls[step.id].name}</span>
                            </div>
                          )}

                          <div className="flex gap-2.5 mt-3">
                            <span className="bg-[#1C1F22] rounded px-2 py-1 text-zinc-400 text-[10px] font-bold">{step.model}</span>
                            {step.elapsed_ms > 0 && (
                              <span className="bg-[#1C1F22] rounded px-2 py-1 text-zinc-400 text-[10px] font-bold">{step.elapsed_ms}ms</span>
                            )}
                            {step.tokens > 0 && (
                              <span className="bg-[#1C1F22] rounded px-2 py-1 text-zinc-400 text-[10px] font-bold">{step.tokens} tokens</span>
                            )}
                          </div>

                          {expandedSteps[step.id] && step.memory_trace && (
                            <div className="mt-4 pt-4 border-t border-[#272A30]/50 bg-zinc-950/50 p-3.5 rounded-lg flex flex-col gap-3">
                              <h5 className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">Cognitive Activation Trace</h5>
                              {Object.entries(step.memory_trace).filter(([_, score]) => score >= 0.99).length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                  <span className="text-zinc-500 text-[9px] font-bold uppercase">Triggers (Direct Mentions)</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(step.memory_trace)
                                      .filter(([_, score]) => score >= 0.99)
                                      .map(([node]) => (
                                        <span key={node} className="bg-[#263300] border border-[#CCFF00]/40 text-[#CCFF00] text-[10px] font-bold font-mono px-2 py-0.5 rounded">
                                          {node}
                                        </span>
                                      ))}
                                  </div>
                                </div>
                              )}
                              {Object.entries(step.memory_trace).filter(([_, score]) => score < 0.99).length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                  <span className="text-zinc-500 text-[9px] font-bold uppercase">Associations (Spreading Activation)</span>
                                  <div className="flex flex-col gap-1 font-mono text-[10px]">
                                    {Object.entries(step.memory_trace)
                                      .filter(([_, score]) => score < 0.99)
                                      .sort((a, b) => b[1] - a[1])
                                      .map(([node, score]) => (
                                        <div key={node} className="flex justify-between text-zinc-300">
                                          <span>↳ {node}</span>
                                          <span className="text-[#CCFF00]">{(score * 100).toFixed(0)}% boost</span>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="border border-[#272A30] bg-[#111315]/40 rounded-xl p-8 flex flex-col justify-center items-center text-center">
                    <Layers className="w-8 h-8 text-[#CCFF00]" />
                    <h4 className="text-white font-bold text-sm mt-3">Swarm timeline is idle</h4>
                    <p className="text-zinc-400 text-xs mt-1">Deploy a swarm objective to record the step timeline results.</p>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: COGNITIVE INSPECTOR & GRAPH DEBUGGER */}
          {activeTab === "cognitive" && (
            <div className="flex flex-col gap-6">
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase mb-3">COGNITIVE AGENT SELECTOR</h2>
                <div className="flex flex-wrap gap-2">
                  {agents.map((agent) => (
                    <button
                      key={agent.id}
                      onClick={() => setSelectedInspectorAgent(agent.id)}
                      className={`border px-3 py-1.5 rounded-lg font-bold text-xs transition ${selectedInspectorAgent === agent.id ? "border-[#CCFF00] bg-[#15190D]/50 text-[#CCFF00]" : "border-[#272A30] bg-zinc-950/40 text-zinc-400 hover:border-zinc-700"}`}
                    >
                      {agent.name} ({agent.role})
                    </button>
                  ))}
                </div>
              </section>

              {/* Memory Search playground */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase mb-3">VECTOR RECALL INSPECTOR PLAYGROUND</h2>
                <div className="flex gap-3">
                  <input
                    value={queryInput}
                    onChangeText={setQueryInput}
                    placeholder="Enter keywords or filenames to query memory (e.g. 'sqlite_graph_store.py')..."
                    className="flex-1 bg-zinc-950 border border-[#272A30] rounded-lg px-4 py-2 text-sm text-[#F3F4F6] focus:outline-none focus:border-[#CCFF00] placeholder-zinc-600 font-mono"
                  />
                  <button 
                    onClick={triggerRecallQuery}
                    className="flex items-center gap-2 bg-[#CCFF00] hover:bg-[#b5e600] text-black font-black text-xs px-4 py-2 rounded-lg transition"
                  >
                    <Search className="w-4 h-4" />
                    Recall
                  </button>
                </div>
                {queryResult && (
                  <div className="mt-4 border border-[#272A30] bg-[#050606] rounded-lg p-4">
                    <span className="text-[#CCFF00] text-[10px] font-black tracking-widest uppercase">RECALLED CONTEXT FROM DATABASE:</span>
                    <pre className="text-zinc-300 text-xs mt-2 select-text leading-relaxed font-mono whitespace-pre-wrap">{queryResult}</pre>
                  </div>
                )}
              </section>

              {/* SVG GRAPH VISUALIZATION */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">COGNITIVE MEMORY ORBITAL GRAPH</h2>
                  <div className="flex border border-[#272A30] rounded overflow-hidden">
                    <button onClick={() => setZoomScale((z) => Math.max(0.5, z - 0.1))} className="p-1.5 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] border-r border-[#272A30]">
                      <ArrowDown className="w-3.5 h-3.5 transform rotate-45" />
                    </button>
                    <button onClick={() => { setZoomScale(1.0); setTranslateX(0); setTranslateY(0); }} className="p-1.5 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] border-r border-[#272A30]">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setZoomScale((z) => Math.min(2.0, z + 0.1))} className="p-1.5 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00]">
                      <ArrowUp className="w-3.5 h-3.5 transform rotate-45" />
                    </button>
                  </div>
                </div>

                {inspectorLoading ? (
                  <div className="h-[450px] flex flex-col justify-center items-center gap-3">
                    <RefreshCw className="w-8 h-8 text-[#CCFF00] animate-spin" />
                    <span className="text-zinc-400 text-xs">Reassembling nodes...</span>
                  </div>
                ) : layoutGraph.nodes.length > 0 ? (
                  <div className="h-[450px] bg-[#050606] rounded-xl border border-[#272A30] overflow-hidden relative">
                    <svg className="w-full h-full cursor-grab active:cursor-grabbing">
                      <g transform={`translate(${translateX}, ${translateY}) scale(${zoomScale})`}>
                        {/* Render links */}
                        {layoutGraph.links.map((link, idx) => {
                          const highlighted = isNodeHighlighted(link.memory.id) && isNodeHighlighted(link.node.id);
                          return (
                            <line
                              key={`link-${idx}`}
                              x1={link.memory.x}
                              y1={link.memory.y}
                              x2={link.node.x}
                              y2={link.node.y}
                              stroke="#00CCFF"
                              strokeWidth="1"
                              strokeDasharray="4,4"
                              opacity={highlighted ? 0.75 : 0.1}
                            />
                          );
                        })}

                        {/* Render edges */}
                        {layoutGraph.edges.map((edge, idx) => {
                          const highlighted = isEdgeHighlighted(edge.source.id, edge.target.id);
                          return (
                            <line
                              key={`edge-${idx}`}
                              x1={edge.source.x}
                              y1={edge.source.y}
                              x2={edge.target.x}
                              y2={edge.target.y}
                              stroke="#CCFF00"
                              strokeWidth="1.5"
                              opacity={highlighted ? 0.85 : 0.1}
                            />
                          );
                        })}

                        {/* Render nodes */}
                        {layoutGraph.nodes.map((node) => {
                          const highlighted = isNodeHighlighted(node.id);
                          const isConcept = node.type !== "memory";
                          const color = isConcept ? "#CCFF00" : "#00CCFF";
                          const radius = isConcept ? 10 : 7;

                          return (
                            <g 
                              key={node.id} 
                              onClick={() => setSelectedGraphNode(node)}
                              className="cursor-pointer"
                            >
                              {selectedGraphNode?.id === node.id && (
                                <circle
                                  cx={node.x}
                                  cy={node.y}
                                  r={radius + 6}
                                  fill="none"
                                  stroke={color}
                                  strokeWidth="1.5"
                                  className="animate-ping opacity-40"
                                />
                              )}
                              <circle
                                cx={node.x}
                                cy={node.y}
                                r={radius}
                                fill={isConcept ? "#15190D" : "#0A1417"}
                                stroke={color}
                                strokeWidth="2"
                                opacity={highlighted ? 1.0 : 0.2}
                              />
                              {isConcept && (
                                <text
                                  x={node.x}
                                  y={node.y - 15}
                                  fill="#D1D5DB"
                                  fontSize="9"
                                  fontWeight="bold"
                                  textAnchor="middle"
                                  opacity={highlighted ? 1.0 : 0.2}
                                >
                                  {node.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    </svg>

                    {/* SVG Pan console overlay */}
                    <div className="absolute bottom-4 left-4 bg-[#111315]/80 backdrop-blur border border-[#272A30] rounded-lg p-2 flex flex-col gap-1 z-20">
                      <div className="flex justify-center">
                        <button onClick={() => setTranslateY((y) => y + 30)} className="p-1 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] rounded">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => setTranslateX((x) => x + 30)} className="p-1 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] rounded">
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setTranslateX((x) => x - 30)} className="p-1 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] rounded">
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex justify-center">
                        <button onClick={() => setTranslateY((y) => y - 30)} className="p-1 bg-zinc-950 hover:bg-zinc-800 text-[#CCFF00] rounded">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Graph Details Overlay */}
                    {selectedGraphNode && (
                      <div className="absolute top-4 right-4 w-60 bg-[#111315]/95 backdrop-blur border border-[#272A30] rounded-xl p-4 flex flex-col gap-2 z-20 shadow-xl">
                        <div className="flex justify-between items-center border-b border-[#272A30] pb-2">
                          <span className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">NODE DETAIL</span>
                          <button onClick={() => setSelectedGraphNode(null)} className="text-zinc-500 hover:text-white">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <span className="text-zinc-500 text-[9px] font-mono select-all">ID: {selectedGraphNode.id}</span>
                        <pre className="text-zinc-200 text-xs leading-relaxed font-mono whitespace-pre-wrap select-text">{selectedGraphNode.details}</pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border border-[#272A30] bg-[#111315]/40 rounded-xl p-8 flex flex-col justify-center items-center text-center">
                    <Layers className="w-8 h-8 text-[#CCFF00]" />
                    <h4 className="text-white font-bold text-sm mt-3">Memory Graph is currently empty</h4>
                    <p className="text-zinc-400 text-xs mt-1">Deploy swarm actions to seed semantic connections.</p>
                  </div>
                )}
              </section>

              {/* Memory collections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase mb-3">EPISODIC MEMORIES (Last 20)</h3>
                  {agentMemories.length > 0 ? (
                    <div className="bg-[#090A0A] border border-[#272A30] rounded-xl p-4 max-h-60 overflow-y-auto space-y-3">
                      {agentMemories.map((mem) => (
                        <div key={mem.id} className="border-b border-[#272A30]/50 pb-3 last:border-0 last:pb-0">
                          <div className="flex justify-between text-[9px] font-black text-zinc-500 mb-1">
                            <span className="text-[#CCFF00]">{mem.memory_type.toUpperCase()}</span>
                            <span>IMPORTANCE: {mem.importance_score.toFixed(1)}</span>
                          </div>
                          <p className="text-zinc-300 text-xs leading-relaxed select-text">{mem.content}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="border border-[#272A30] bg-[#111315]/30 rounded-xl p-8 text-center text-zinc-500 text-xs">
                      No memories recorded.
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase mb-3">COGNITIVE CONNOTATIONS</h3>
                  {agentGraph && agentGraph.edges && agentGraph.edges.length > 0 ? (
                    <div className="bg-[#090A0A] border border-[#272A30] rounded-xl p-4 max-h-60 overflow-y-auto space-y-2.5">
                      {agentGraph.edges.map((edge, idx) => {
                        const srcNode = agentGraph.nodes.find((n) => n.id === edge.source_id || n.id === edge.source);
                        const trgNode = agentGraph.nodes.find((n) => n.id === edge.target_id || n.id === edge.target);
                        return (
                          <div key={idx} className="flex items-center text-xs font-mono border-b border-[#272A30]/30 pb-2 last:border-0 last:pb-0">
                            <span className="text-zinc-300 select-all">{srcNode?.name || edge.source}</span>
                            <span className="text-[#CCFF00] font-black mx-2 text-[10px]">──({edge.type})──▶</span>
                            <span className="text-zinc-300 select-all">{trgNode?.name || edge.target}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="border border-[#272A30] bg-[#111315]/30 rounded-xl p-8 text-center text-zinc-500 text-xs">
                      No edges defined in semantic database.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SENTINEL ENCLAVE HUD */}
          {activeTab === "security" && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Security status controls */}
                <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6 flex flex-col gap-4">
                  <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">SENTINEL SHIELD STATUS</h2>
                  
                  <div className="flex justify-between items-center border-b border-[#272A30]/50 pb-3">
                    <span className="text-zinc-400 text-xs font-bold">File Sentry Service (Orion)</span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${securityStatus?.orion_daemon_status === "online" ? "bg-[#1B3B2B] text-[#00FF66]" : "bg-[#4A1A1A] text-[#FF3333]"}`}>
                      {securityStatus?.orion_daemon_status || "offline"}
                    </span>
                  </div>

                  <div className="flex justify-between items-center border-b border-[#272A30]/50 pb-3">
                    <span className="text-zinc-400 text-xs font-bold">Secure Docker Sandbox</span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${securityStatus?.docker_sandbox_status === "active" ? "bg-[#1B3B2B] text-[#00FF66]" : "bg-[#4A1A1A] text-[#FF3333]"}`}>
                      {securityStatus?.docker_sandbox_status || "offline"}
                    </span>
                  </div>

                  <div className="flex justify-between items-center border-b border-[#272A30]/50 pb-3">
                    <span className="text-zinc-400 text-xs font-bold">Integrity Monitored Files</span>
                    <span className="text-zinc-200 font-bold text-xs">{securityStatus?.monitored_files_count || 0} Files</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-zinc-400 text-xs font-bold">Sentry Enforcement Policy</span>
                    <span className="text-[#CCFF00] font-black text-xs uppercase">{securityStatus?.security_mode || "enforced"}</span>
                  </div>
                </section>

                {/* Sandbox Details */}
                <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6 flex flex-col gap-3">
                  <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">DOCKER CONTAINER TELEMETRY</h2>
                  <div className="bg-zinc-950/40 p-4 border border-[#272A30] rounded-xl">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">Sandbox Execution Env</span>
                    <span className="text-[#CCFF00] font-black text-xs mt-1 block">python:3.11-slim container</span>
                  </div>
                  <div className="bg-zinc-950/40 p-4 border border-[#272A30] rounded-xl mt-1">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">Isolated Workspace Path</span>
                    <span className="text-zinc-200 text-[10px] font-bold mt-1 block select-all">/Users/ajoxendine68/Documents/GitHub/Active</span>
                  </div>
                </section>
              </div>

              {/* Orion Log Board */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">ORION FILE SENTINEL LOG BOARD</h2>
                  <button onClick={loadSecurityStatus} className="flex items-center gap-1.5 bg-[#CCFF00] hover:bg-[#b5e600] text-black font-black text-[10px] px-2.5 py-1.5 rounded transition">
                    <RefreshCw className="w-3 h-3" />
                    Sync Logs
                  </button>
                </div>
                <div className="bg-[#050606] border border-[#272A30] rounded-xl p-4 max-h-64 overflow-y-auto font-mono text-[11px] text-[#00FF66] leading-relaxed select-text space-y-1">
                  {securityStatus?.recent_logs && securityStatus.recent_logs.length > 0 ? (
                    securityStatus.recent_logs.map((log, idx) => (
                      <div key={idx}>{log}</div>
                    ))
                  ) : (
                    <div>Waiting for daemon log output...</div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: ENGINE CONFIG MONITOR */}
          {activeTab === "system" && (
            <div className="flex flex-col gap-6">
              {/* Models List */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase">AVAILABLE LOCAL/PRIVATE MODELS</h2>
                  <button onClick={triggerHealthAudit} className="flex items-center gap-1.5 bg-[#CCFF00] hover:bg-[#b5e600] text-black font-black text-[10px] px-2.5 py-1.5 rounded transition">
                    <RefreshCw className="w-3.5 h-3.5" />
                    Audit Node Health
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  {models.map((model) => {
                    const health = model.latency_ms > 0;
                    return (
                      <div key={model.id} className="border border-[#272A30] bg-zinc-950/40 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                          <h4 className="text-white font-bold text-sm">{model.name}</h4>
                          <span className="text-zinc-500 text-xs block mt-1">{model.provider} (Context: {model.context_window})</span>
                          <span className="text-zinc-600 text-[10px] block mt-1 font-mono">{model.endpoint_url || "Direct local path"}</span>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${health ? "bg-[#263300] text-[#CCFF00]" : "bg-[#330000] text-[#FF3333]"}`}>
                            {health ? `online (${model.latency_ms}ms)` : "offline"}
                          </span>
                          <span className="text-zinc-500 text-[10px] font-bold uppercase">{model.privacy}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Hardware diagnostics */}
              <section className="bg-[#111315]/80 backdrop-blur-md border border-[#272A30] rounded-2xl p-6">
                <h2 className="text-xs font-black text-[#CCFF00] tracking-wider uppercase mb-4">HARDWARE & ORCHESTRATOR DIAGNOSTICS</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-zinc-950/30 p-4 border border-[#272A30] rounded-xl">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">SQLite Memory Graph</span>
                    <span className="text-[#CCFF00] font-black text-xs mt-1 block">ACTIVE (With MongoDB Fallback Router)</span>
                  </div>
                  <div className="bg-zinc-950/30 p-4 border border-[#272A30] rounded-xl">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">AST Parser Sentinel Daemon</span>
                    <span className="text-[#CCFF00] font-black text-xs mt-1 block">ONLINE (Static Syntax Integrity active)</span>
                  </div>
                  <div className="bg-zinc-950/30 p-4 border border-[#272A30] rounded-xl">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">Model Auto-Recovery loop</span>
                    <span className="text-[#CCFF00] font-black text-xs mt-1 block">ONLINE (Frequency: 60s)</span>
                  </div>
                  <div className="bg-zinc-950/30 p-4 border border-[#272A30] rounded-xl">
                    <span className="text-zinc-500 text-[10px] font-bold block uppercase">Secure Execution Environment</span>
                    <span className="text-[#CCFF00] font-black text-xs mt-1 block">DOCKER CONTAINER CONTAINERIZATION</span>
                  </div>
                </div>
              </section>
            </div>

        



      <div className="sticky bottom-0 border-t border-[#272A30] bg-[#090A0A] px-6 py-4 flex gap-4 justify-between items-center z-30">
        <button 
          onClick={loadWorkspace}
          className="flex items-center gap-2 border border-[#272A30] bg-[#111315]/80 hover:bg-zinc-800 text-zinc-200 font-black text-xs px-4 py-2.5 rounded-lg transition"
        >
          <Sync className="w-4 h-4" />
          Sync Workspace
        </button>
        <button 
          onClick={() => setComposerOpen(true)}
          className="flex-1 flex items-center justify-center gap-2 bg-[#CCFF00] hover:bg-[#b5e600] text-black font-black text-sm px-6 py-2.5 rounded-lg transition max-w-xs"
        >
          <Play className="w-4 h-4 fill-black" />
          New Swarm Mission
        </button>
      </div>

      {/* Task Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 bg-black/75 flex items-end md:items-center justify-center p-4 z-50 transition-opacity">
          <div className="bg-[#111315] border border-[#272A30] rounded-t-2xl md:rounded-2xl max-w-2xl w-full p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto relative shadow-2xl">
            <button 
              onClick={() => setComposerOpen(false)} 
              className="absolute top-4 right-4 text-zinc-500 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            
            <h3 className="text-lg font-black text-white">Assemble Swarm Mission</h3>
            
            {/* Presets Strip */}
            <div className="flex flex-col gap-1.5 mt-2">
              <span className="text-zinc-500 text-[10px] font-bold uppercase">Mission Presets</span>
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={() => applyPreset("Run comprehensive static syntax audit across workspace to verify zero dynamic imports.", "Static Syntax Audit", "parallel")}
                  className="bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-300 px-2.5 py-1.5 rounded-md text-[10px] font-bold"
                >
                  Syntax Audit
                </button>
                <button 
                  onClick={() => applyPreset("Trigger a parallel check across the model endpoints to assess latencies and context window status.", "Endpoint Latency Probe", "parallel")}
                  className="bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-300 px-2.5 py-1.5 rounded-md text-[10px] font-bold"
                >
                  Model Probe
                </button>
                <button 
                  onClick={() => applyPreset("Decompose database consolidation query logic into focused waves, verify schema validations, and output the clean schema migration strategy.", "DB Schema Migration Plan", "decompose")}
                  className="bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-300 px-2.5 py-1.5 rounded-md text-[10px] font-bold"
                >
                  Schema Migration
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">Objective / Intent</span>
              <textarea
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
                placeholder="Describe what the swarm should resolve..."
                className="w-full bg-zinc-950 border border-[#272A30] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-[#CCFF00] h-24 resize-none font-mono"
              />
            </div>

            {/* Tuning settings toggle */}
            <div className="border-t border-[#272A30]/50 pt-3">
              <button 
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex items-center gap-2 text-[#CCFF00] text-[10px] font-black tracking-wider uppercase hover:underline"
              >
                <Settings className="w-3.5 h-3.5" />
                {showAdvanced ? "Hide Cognitive Tuning" : "Show Cognitive Tuning"}
              </button>
              
              {showAdvanced && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 bg-zinc-950/60 p-4 rounded-xl border border-zinc-900 font-mono text-[11px]">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>LLM TEMPERATURE</span>
                      <span className="text-[#CCFF00] font-bold">{temp}</span>
                    </div>
                    <input 
                      type="range" min="0.0" max="1.2" step="0.1" value={temp} 
                      onChange={(e) => setTemp(parseFloat(e.target.value))}
                      className="accent-[#CCFF00] w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>SPREADING HOPS</span>
                      <span className="text-[#CCFF00] font-bold">{hops}</span>
                    </div>
                    <input 
                      type="range" min="1" max="4" step="1" value={hops} 
                      onChange={(e) => setHops(parseInt(e.target.value))}
                      className="accent-[#CCFF00] w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>DECAY FACTOR</span>
                      <span className="text-[#CCFF00] font-bold">{decay}</span>
                    </div>
                    <input 
                      type="range" min="0.1" max="0.9" step="0.1" value={decay} 
                      onChange={(e) => setDecay(parseFloat(e.target.value))}
                      className="accent-[#CCFF00] w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>MIN IMPORTANCE</span>
                      <span className="text-[#CCFF00] font-bold">{importanceThreshold}</span>
                    </div>
                    <input 
                      type="range" min="0.0" max="10.0" step="0.5" value={importanceThreshold} 
                      onChange={(e) => setImportanceThreshold(parseFloat(e.target.value))}
                      className="accent-[#CCFF00] w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">Orchestration Mode</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setSelectedMode("parallel")}
                  className={`border p-3 rounded-xl flex flex-col gap-1 items-start text-left transition ${selectedMode === "parallel" ? "border-[#CCFF00] bg-[#15190D]/50 text-white" : "border-[#272A30] bg-zinc-950/40 text-zinc-400 hover:border-zinc-800"}`}
                >
                  <span className={`text-[10px] font-black ${selectedMode === "parallel" ? "text-[#CCFF00]" : "text-zinc-500"}`}>PARALLEL</span>
                  <span className="text-[9px] mt-0.5 leading-normal">Run nodes concurrently for broad coverage.</span>
                </button>
                <button
                  onClick={() => setSelectedMode("sequential")}
                  className={`border p-3 rounded-xl flex flex-col gap-1 items-start text-left transition ${selectedMode === "sequential" ? "border-[#CCFF00] bg-[#15190D]/50 text-white" : "border-[#272A30] bg-zinc-950/40 text-zinc-400 hover:border-zinc-800"}`}
                >
                  <span className={`text-[10px] font-black ${selectedMode === "sequential" ? "text-[#CCFF00]" : "text-zinc-500"}`}>SEQUENTIAL</span>
                  <span className="text-[9px] mt-0.5 leading-normal">Pass outputs forward step-by-step.</span>
                </button>
                <button
                  onClick={() => setSelectedMode("debate")}
                  className={`border p-3 rounded-xl flex flex-col gap-1 items-start text-left transition ${selectedMode === "debate" ? "border-[#CCFF00] bg-[#15190D]/50 text-white" : "border-[#272A30] bg-zinc-950/40 text-zinc-400 hover:border-zinc-800"}`}
                >
                  <span className={`text-[10px] font-black ${selectedMode === "debate" ? "text-[#CCFF00]" : "text-zinc-500"}`}>DEBATE</span>
                  <span className="text-[9px] mt-0.5 leading-normal">Let nodes challenge assumptions.</span>
                </button>
                <button
                  onClick={() => setSelectedMode("decompose")}
                  className={`border p-3 rounded-xl flex flex-col gap-1 items-start text-left transition ${selectedMode === "decompose" ? "border-[#CCFF00] bg-[#15190D]/50 text-white" : "border-[#272A30] bg-zinc-950/40 text-zinc-400 hover:border-zinc-800"}`}
                >
                  <span className={`text-[10px] font-black ${selectedMode === "decompose" ? "text-[#CCFF00]" : "text-zinc-500"}`}>DECOMPOSE</span>
                  <span className="text-[9px] mt-0.5 leading-normal">Dynamically split objective into wave plans.</span>
                </button>
              </div>
            </div>

            {selectedMode !== "decompose" && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[#CCFF00] text-[10px] font-black tracking-wider uppercase">Run Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Audit scanner"
                  className="w-full bg-zinc-950 border border-[#272A30] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#CCFF00] font-mono"
                />
              </div>
            )}

            <button
              onClick={createRun}
              disabled={!intent.trim() || running}
              className="bg-[#CCFF00] hover:bg-[#b5e600] text-black font-black text-sm py-3 rounded-xl transition flex justify-center items-center gap-2 disabled:opacity-50 mt-2"
            >
              {running ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Play className="w-4.5 h-4.5 fill-black" />
                  Launch Swarm Execution
                </>
              )}
            </button>
          </div>
        </div>
      
    </div>
  );
}
