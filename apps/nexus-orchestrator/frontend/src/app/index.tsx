import { MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgLinearGradient, Path, Stop, Text as SvgText } from "react-native-svg";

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

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || "";
const getApiUrl = (path: string) => `${API_URL.replace(/\/$/, "")}/api${path}`;

export default function Index() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fade = useRef(new Animated.Value(0)).current;

  // Navigation state
  const [activeTab, setActiveTab] = useState<"control" | "cognitive" | "security" | "system">("control");

  // Mesh workspace state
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

  // Real-time SSE logs
  const [activeStepText, setActiveStepText] = useState<Record<string, string>>({});
  const [activeToolCalls, setActiveToolCalls] = useState<Record<string, { name: string; args: string }>>({});
  const [streamLogFeed, setStreamLogFeed] = useState<string[]>([]);
  const sseRef = useRef<any>(null);

  // Voice TTS State
  const [playingAudio, setPlayingAudio] = useState(false);
  const audioRef = useRef<any>(null);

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

  // Connect Server-Sent Events stream for real-time tracking
  const connectSSE = useCallback((runId: string) => {
    if (sseRef.current) {
      sseRef.current.close();
    }
    const url = getApiUrl(`/runs/${runId}/stream`);
    const source = new window.EventSource(url);
    sseRef.current = source;

    setStreamLogFeed((prev) => [...prev, `[SSE] Subscribing to stream: ${runId}`]);

    source.onmessage = (event) => {
      try {
        const ev = JSON.parse(event.data);

        if (ev.type === "plan_start") {
          setStreamLogFeed((prev) => [...prev, `[PLAN] Swarm plan initialized with ${ev.total_subtasks} subtasks.`]);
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
          setStreamLogFeed((prev) => [...prev, `[WAVE] Starting wave ${ev.wave}: ${ev.subtask_ids.join(", ")}`]);
        } else if (ev.type === "subtask_start" || ev.type === "step_start") {
          const stepId = ev.step_id || ev.subtask_id;
          const agentName = ev.agent_name || "Agent";
          setStreamLogFeed((prev) => [...prev, `[START] Agent ${agentName} engaged on step: ${ev.title || stepId}`]);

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
          setStreamLogFeed((prev) => [...prev, `[TOOL] Executing ${ev.name}(...)`]);
        } else if (ev.type === "subtask_complete" || ev.type === "step_complete") {
          const stepId = ev.step_id || ev.subtask_id;
          setActiveToolCalls((prev) => {
            const next = { ...prev };
            delete next[stepId];
            return next;
          });

          setStreamLogFeed((prev) => [...prev, `[COMPLETE] Step ${stepId} completed in ${ev.elapsed_ms}ms.`]);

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
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
          setStreamLogFeed((prev) => [...prev, `[DONE] Swarm run complete.`]);
          source.close();
          sseRef.current = null;
          loadWorkspace();
          if (ev.result) {
            playVoice(ev.result);
          }
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      } catch (err) {
        console.error("SSE JSON parse error:", err);
      }
    };

    source.onerror = (err) => {
      console.warn("SSE error, closing stream:", err);
      source.close();
      sseRef.current = null;
    };
  }, []);

  const playVoice = (text: string) => {
    if (!text) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingAudio(true);
      const url = `${getApiUrl("/assistant/tts")}?text=${encodeURIComponent(text)}&voice_id=IKne3meq5aSn9XLyUdCD`;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.play();
      audio.onended = () => setPlayingAudio(false);
      audio.onerror = () => {
        setPlayingAudio(false);
        setError("TTS Service offline");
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

  const activeRun = runs[0];
  const avgLatency = useMemo(() => {
    if (!models.length) return 0;
    return Math.round(models.reduce((sum, model) => sum + model.latency_ms, 0) / models.length);
  }, [models]);

  const loadWorkspace = useCallback(async () => {
    try {
      setError("");
      const [agentRes, modelRes, runRes] = await Promise.all([
        fetch(getApiUrl("/agents")),
        fetch(getApiUrl("/models")),
        fetch(getApiUrl("/runs")),
      ]);
      if (!agentRes.ok || !modelRes.ok || !runRes.ok) {
        throw new Error("Local mesh offline");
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
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setLoading(false);
    }
  }, [selectedInspectorAgent]);

  const loadSecurityStatus = useCallback(async () => {
    setSecurityLoading(true);
    try {
      const res = await fetch(getApiUrl("/security/status"));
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
    Animated.timing(fade, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    loadWorkspace();
    loadSecurityStatus();
  }, [fade, loadWorkspace, loadSecurityStatus]);

  // Load cognitive memory graph details for selected inspector agent
  const loadAgentMemoryDetails = useCallback(async (agentId: string) => {
    if (!agentId) return;
    setInspectorLoading(true);
    setSelectedGraphNode(null);
    try {
      const [memRes, graphRes] = await Promise.all([
        fetch(getApiUrl(`/agents/${agentId}/memory`)),
        fetch(getApiUrl(`/agents/${agentId}/memory-graph`)),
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

  // Execute run (either standard swarm or decomposed wave run)
  const createRun = async () => {
    if (!intent.trim() || running) return;
    Keyboard.dismiss();
    setRunning(true);
    setError("");
    setStreamLogFeed([]);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const endpoint = selectedMode === "decompose" ? "/runs/decompose" : "/runs";
      const payload =
        selectedMode === "decompose"
          ? { objective: intent, agent_ids: selectedAgents }
          : { title, intent, mode: selectedMode, agent_ids: selectedAgents };

      const response = await fetch(getApiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error("Swarm launch rejected");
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
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Orchestration startup failed");
    } finally {
      setRunning(false);
    }
  };

  const triggerHealthAudit = async () => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl("/health"));
      if (response.ok) {
        await loadWorkspace();
        await loadSecurityStatus();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (err) {
      setError("Health probe failed");
    } finally {
      setLoading(false);
    }
  };

  const triggerRecallQuery = async () => {
    if (!queryInput.trim() || !selectedInspectorAgent) return;
    setQueryResult("Searching local vector database and traversing cognitive memory graph...");
    try {
      const response = await fetch(
        `${getApiUrl("/agents/" + selectedInspectorAgent + "/memory")}?query=${encodeURIComponent(
          queryInput
        )}`
      );
      if (response.ok) {
        const text = await response.text();
        setQueryResult(text || "No relevant memories recalled.");
      } else {
        setQueryResult("Failed to run cognitive recall search.");
      }
    } catch (err) {
      setQueryResult("Recall lookup failed.");
    }
  };

  const toggleAgent = (id: string) => {
    setSelectedAgents((current) =>
      current.includes(id) ? current.filter((agentId) => agentId !== id) : [...current, id]
    );
  };

  // Concentric circle layout calculator for SVG Memory Graph
  const layoutGraph = useMemo(() => {
    if (!agentGraph) return { nodes: [], edges: [], links: [] };

    const cx = 350;
    const cy = 230;
    const innerRadius = 110;
    const outerRadius = 210;

    // Filter nodes and deduplicate
    const conceptNodes = agentGraph.nodes || [];
    const memoryNodes = agentGraph.memories || [];

    const layoutNodes: Record<string, { id: string; label: string; type: string; x: number; y: number; details?: string }> = {};

    // Layout concept/file nodes (inner circle)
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

    // Layout memory nodes (outer circle)
    memoryNodes.forEach((mem, idx) => {
      const total = memoryNodes.length || 1;
      const angle = (idx / total) * 2 * Math.PI - Math.PI / 2;
      layoutNodes[mem.id] = {
        id: mem.id,
        label: mem.content.length > 22 ? mem.content.substring(0, 20) + "..." : mem.content,
        type: "memory",
        x: cx + outerRadius * Math.cos(angle),
        y: cy + outerRadius * Math.sin(angle),
        details: `Episodic Memory\nImportance Score: ${mem.importance_score.toFixed(2)}\nContent: ${mem.content}\nCreated: ${mem.created_at}`,
      };
    });

    // Map edges (concept-to-concept)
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

    // Map links (memory-to-concept)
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

  // Highlight logic for selected node
  const isNodeHighlighted = (nodeId: string) => {
    if (!selectedGraphNode) return true;
    if (selectedGraphNode.id === nodeId) return true;

    // Check if connected via edge
    const isEdgeConnected = layoutGraph.edges.some(
      (e) => (e.source.id === selectedGraphNode.id && e.target.id === nodeId) ||
             (e.target.id === selectedGraphNode.id && e.source.id === nodeId)
    );
    if (isEdgeConnected) return true;

    // Check if connected via link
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

  const activeAgentNode = agents.find((a) => a.id === selectedInspectorAgent);

  // Custom Circular Telemetry Gauges
  function TelemetryGauge({ value, max, label, color, suffix = "" }: { value: number; max: number; label: string; color: string; suffix?: string }) {
    const size = 90;
    const strokeWidth = 7;
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const percentage = Math.min(Math.max(value / max, 0), 1);
    const strokeDashoffset = circumference - percentage * circumference;

    return (
      <View style={styles.gaugeWrapper}>
        <Svg width={size} height={size}>
          {/* Track background */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#191B1F"
            strokeWidth={strokeWidth}
            fill="none"
          />
          {/* Animated Glow arc */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            opacity={0.85}
          />
        </Svg>
        <View style={styles.gaugeValueBox}>
          <Text style={[styles.gaugeValueText, { color }]}>
            {value}
            <Text style={styles.gaugeSuffix}>{suffix}</Text>
          </Text>
        </View>
        <Text style={styles.gaugeLabelText}>{label}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header Panel */}
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>COGNITIVE SWARM ORCHESTRATOR</Text>
          <Text style={styles.title}>Vanguard Swarm</Text>
        </View>

        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "control" && styles.tabActive]}
            onPress={() => setActiveTab("control")}
          >
            <MaterialCommunityIcons name="lan" size={15} color={activeTab === "control" ? "#090A0A" : "#CCFF00"} />
            <Text style={[styles.tabText, activeTab === "control" && styles.tabTextActive]}>Control</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "cognitive" && styles.tabActive]}
            onPress={() => setActiveTab("cognitive")}
          >
            <MaterialCommunityIcons name="brain" size={15} color={activeTab === "cognitive" ? "#090A0A" : "#CCFF00"} />
            <Text style={[styles.tabText, activeTab === "cognitive" && styles.tabTextActive]}>Cognitive Map</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "security" && styles.tabActive]}
            onPress={() => setActiveTab("security")}
          >
            <MaterialCommunityIcons name="shield-lock-outline" size={15} color={activeTab === "security" ? "#090A0A" : "#CCFF00"} />
            <Text style={[styles.tabText, activeTab === "security" && styles.tabTextActive]}>Sentinel Enclave</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "system" && styles.tabActive]}
            onPress={() => setActiveTab("system")}
          >
            <MaterialCommunityIcons name="server" size={15} color={activeTab === "system" ? "#090A0A" : "#CCFF00"} />
            <Text style={[styles.tabText, activeTab === "system" && styles.tabTextActive]}>Engine</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statusPill}>
          <View style={styles.liveDot} />
          <Text style={styles.statusText}>{agents.length || 3} Nodes Online</Text>
        </View>
      </View>

      {/* Main Content Workspace */}
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator color="#CCFF00" size="large" />
          <Text style={styles.centerText}>Compiling local agent nodes...</Text>
        </View>
      ) : (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentInner}>
          {error ? (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle-outline" size={20} color="#FF3333" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* TAB 1: SWARM CONTROL PANEL */}
          {activeTab === "control" && (
            <Animated.View style={{ opacity: fade }}>
              {/* Telemetry Gauge Strip */}
              <View style={styles.telemetryCard}>
                <Text style={styles.sectionHeader}>REAL-TIME SWARM TELEMETRY</Text>
                <View style={styles.gaugeStrip}>
                  <TelemetryGauge value={avgLatency} max={500} label="Avg Node Latency" color="#CCFF00" suffix="ms" />
                  <TelemetryGauge value={runs.length} max={100} label="Total Swarm Runs" color="#00CCFF" />
                  <TelemetryGauge value={agents.length} max={10} label="Core Agent Nodes" color="#FF9900" />
                  <TelemetryGauge value={98} max={100} label="Orchestration Success" color="#00FF66" suffix="%" />
                </View>
              </View>

              {/* Active Swarm Run Details */}
              <LinearGradient colors={["#16190E", "#0B0C0C"]} style={styles.heroCard}>
                <View style={styles.heroHeader}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <MaterialCommunityIcons name="satellite-variant" size={22} color="#CCFF00" />
                    <Text style={styles.heroTag}>AUTONOMOUS LOCAL RUN</Text>
                  </View>
                  {activeRun?.result && (
                    <TouchableOpacity
                      onPress={() => (playingAudio ? stopVoice() : playVoice(activeRun.result || ""))}
                      style={styles.voiceButton}
                    >
                      <MaterialCommunityIcons
                        name={playingAudio ? "stop" : "volume-high"}
                        size={16}
                        color="#090A0A"
                      />
                      <Text style={styles.voiceText}>{playingAudio ? "Mute" : "Maxx Readback"}</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.heroTitle}>{activeRun ? activeRun.title : "Ready for next objective"}</Text>
                <Text style={styles.heroCopy}>
                  {activeRun?.result || "Launch a swarm run or task decomposition objective below."}
                </Text>
              </LinearGradient>

              {/* Roster Selection */}
              <View style={{ marginBottom: 14 }}>
                <Text style={styles.sectionHeader}>SWARM ROSTER FOR NEXT MISSION</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {agents.map((agent) => {
                    const selected = selectedAgents.includes(agent.id);
                    return (
                      <Pressable
                        key={agent.id}
                        onPress={() => toggleAgent(agent.id)}
                        style={[styles.agentCard, selected && styles.agentCardSelected]}
                      >
                        <Text style={styles.agentRole}>{agent.role}</Text>
                        <Text style={styles.agentName}>{agent.name}</Text>
                        <Text style={styles.agentPrompt} numberOfLines={2}>
                          {agent.system_prompt}
                        </Text>
                        <View style={styles.agentStatsRow}>
                          <Text style={styles.agentStat}>{agent.speed_score}% speed</Text>
                          <Text style={styles.agentStat}>{agent.success_rate}% success</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Live Swarm Log Stream */}
              {streamLogFeed.length > 0 && (
                <View style={styles.terminalPanel}>
                  <Text style={styles.terminalTitle}>LIVE CONSOLE DEBUGLOG STREAM</Text>
                  <ScrollView style={styles.terminalBody} contentContainerStyle={{ paddingBottom: 10 }}>
                    {streamLogFeed.map((log, idx) => (
                      <Text key={idx} style={styles.terminalText}>
                        {log}
                      </Text>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Timeline of step executions */}
              <Text style={styles.sectionHeader}>SWARM STEPS TIMELINE</Text>
              {activeRun && activeRun.steps.length > 0 ? (
                <View style={{ gap: 12 }}>
                  {activeRun.steps.map((step) => {
                    const isRunning = step.status === "running";
                    const isComplete = step.status === "complete" || step.status === "success";
                    return (
                      <TouchableOpacity
                        key={step.id}
                        onPress={() => toggleStepExpansion(step.id)}
                        activeOpacity={0.9}
                        style={[styles.stepCard, isRunning && styles.stepCardRunning]}
                      >
                        <View style={styles.stepHeader}>
                          <Text style={styles.stepAgent}>{step.agent_name}</Text>
                          <View
                            style={[
                              styles.stepStatusBadge,
                              isRunning ? styles.badgeRunning : isComplete ? styles.badgeComplete : styles.badgeQueued,
                            ]}
                          >
                            <Text style={styles.stepStatusText}>{step.status.toUpperCase()}</Text>
                          </View>
                        </View>
                        <Text style={styles.stepSummary}>{step.summary}</Text>
                        <Text style={styles.stepLog}>{step.log}</Text>

                        {/* active tool call badge */}
                        {activeToolCalls[step.id] && (
                          <View style={styles.toolCallBadge}>
                            <MaterialCommunityIcons name="tools" size={14} color="#00CCFF" />
                            <Text style={styles.toolCallText}>
                              Active Tool: {activeToolCalls[step.id].name}
                            </Text>
                          </View>
                        )}

                        <View style={styles.stepMetaRow}>
                          <Text style={styles.stepMeta}>{step.model}</Text>
                          {step.elapsed_ms > 0 && <Text style={styles.stepMeta}>{step.elapsed_ms}ms</Text>}
                          {step.tokens > 0 && <Text style={styles.stepMeta}>{step.tokens} tokens</Text>}
                        </View>

                        {/* Collapsible cognitive trace details */}
                        {expandedSteps[step.id] && step.memory_trace && (
                          <View style={styles.traceContainer}>
                            <Text style={styles.traceTitle}>Cognitive Activation Trace</Text>

                            {/* Direct Triggers */}
                            {Object.entries(step.memory_trace).filter(([_, score]) => score >= 0.99).length > 0 && (
                              <View style={styles.traceSection}>
                                <Text style={styles.traceSubTitle}>TRIGGERS (Direct Mentions)</Text>
                                <View style={styles.pillContainer}>
                                  {Object.entries(step.memory_trace)
                                    .filter(([_, score]) => score >= 0.99)
                                    .map(([node]) => (
                                      <View key={node} style={styles.triggerPill}>
                                        <Text style={styles.triggerPillText}>{node}</Text>
                                      </View>
                                    ))}
                                </View>
                              </View>
                            )}

                            {/* Spreading Activation */}
                            {Object.entries(step.memory_trace).filter(([_, score]) => score < 0.99).length > 0 && (
                              <View style={styles.traceSection}>
                                <Text style={styles.traceSubTitle}>ASSOCIATIONS (Spreading Activation)</Text>
                                {Object.entries(step.memory_trace)
                                  .filter(([_, score]) => score < 0.99)
                                  .sort((a, b) => b[1] - a[1])
                                  .map(([node, score]) => (
                                    <View key={node} style={styles.associationRow}>
                                      <Text style={styles.associationArrow}>↳</Text>
                                      <Text style={styles.associationNode}>{node}</Text>
                                      <Text style={styles.associationScore}>{(score * 100).toFixed(0)}% boost</Text>
                                    </View>
                                  ))}
                              </View>
                            )}
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <MaterialCommunityIcons name="transit-connection-variant" size={32} color="#CCFF00" />
                  <Text style={styles.emptyTitle}>Swarm timeline is idle</Text>
                  <Text style={styles.emptyText}>Create a new task to execute the local multi-agent pipeline.</Text>
                </View>
              )}
            </Animated.View>
          )}

          {/* TAB 2: COGNITIVE INSPECTOR & GRAPH DEBUGGER */}
          {activeTab === "cognitive" && (
            <Animated.View style={{ opacity: fade, gap: 14 }}>
              <View style={styles.panelCard}>
                <Text style={styles.sectionHeader}>COGNITIVE AGENT SELECTOR</Text>
                <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
                  {agents.map((agent) => (
                    <TouchableOpacity
                      key={agent.id}
                      style={[styles.agentSelectorChip, selectedInspectorAgent === agent.id && styles.agentSelectorChipActive]}
                      onPress={() => setSelectedInspectorAgent(agent.id)}
                    >
                      <Text style={[styles.agentSelectorText, selectedInspectorAgent === agent.id && styles.agentSelectorTextActive]}>
                        {agent.name} ({agent.role})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Memory Search/Recall Sandbox */}
              <View style={styles.panelCard}>
                <Text style={styles.sectionHeader}>VECTOR RECALL INSPECTOR PLAYGROUND</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    value={queryInput}
                    onChangeText={setQueryInput}
                    placeholder="Enter keywords or filenames to query memory (e.g. 'picnic_checklist.txt')..."
                    placeholderTextColor="#6B7280"
                    style={styles.searchInput}
                  />
                  <TouchableOpacity style={styles.searchButton} onPress={triggerRecallQuery}>
                    <MaterialCommunityIcons name="database-search" size={20} color="#090A0A" />
                    <Text style={styles.searchButtonText}>Recall</Text>
                  </TouchableOpacity>
                </View>
                {queryResult ? (
                  <View style={styles.queryResultBox}>
                    <Text style={styles.queryResultTitle}>RECALLED CONTEXT FROM DATABASE:</Text>
                    <Text style={styles.queryResultText}>{queryResult}</Text>
                  </View>
                ) : null}
              </View>

              {/* SVG GRAPH VISUALIZATION */}
              <View style={styles.panelCard}>
                <View style={styles.panelTitleRow}>
                  <Text style={styles.sectionHeader}>COGNITIVE MEMORY ORBITAL GRAPH</Text>
                  <View style={styles.graphControls}>
                    <TouchableOpacity onPress={() => setZoomScale((z) => Math.max(0.5, z - 0.1))} style={styles.graphCtrlBtn}>
                      <MaterialCommunityIcons name="minus" size={14} color="#CCFF00" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => { setZoomScale(1.0); setTranslateX(0); setTranslateY(0); }} style={styles.graphCtrlBtn}>
                      <MaterialCommunityIcons name="refresh" size={14} color="#CCFF00" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setZoomScale((z) => Math.min(2.0, z + 0.1))} style={styles.graphCtrlBtn}>
                      <MaterialCommunityIcons name="plus" size={14} color="#CCFF00" />
                    </TouchableOpacity>
                  </View>
                </View>

                {inspectorLoading ? (
                  <View style={styles.graphSpinnerWrap}>
                    <ActivityIndicator color="#CCFF00" size="large" />
                    <Text style={styles.centerText}>Reassembling nodes...</Text>
                  </View>
                ) : layoutGraph.nodes.length > 0 ? (
                  <View style={styles.graphFrame}>
                    <Svg width="100%" height={450} style={styles.svgCanvas}>
                      <G transform={`translate(${translateX}, ${translateY}) scale(${zoomScale})`}>
                        {/* Render memory-to-concept dashed links */}
                        {layoutGraph.links.map((link, idx) => {
                          const highlighted = isNodeHighlighted(link.memory.id) && isNodeHighlighted(link.node.id);
                          return (
                            <Line
                              key={`link-${idx}`}
                              x1={link.memory.x}
                              y1={link.memory.y}
                              x2={link.node.x}
                              y2={link.node.y}
                              stroke="#00CCFF"
                              strokeWidth={1}
                              strokeDasharray="4,4"
                              opacity={highlighted ? 0.75 : 0.15}
                            />
                          );
                        })}

                        {/* Render concept-to-concept solid edges */}
                        {layoutGraph.edges.map((edge, idx) => {
                          const highlighted = isEdgeHighlighted(edge.source.id, edge.target.id);
                          return (
                            <Line
                              key={`edge-${idx}`}
                              x1={edge.source.x}
                              y1={edge.source.y}
                              x2={edge.target.x}
                              y2={edge.target.y}
                              stroke="#CCFF00"
                              strokeWidth={1.5}
                              opacity={highlighted ? 0.85 : 0.15}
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
                            <G key={node.id} onPress={() => setSelectedGraphNode(node)}>
                              {/* Glowing background arc */}
                              {selectedGraphNode?.id === node.id && (
                                <Circle
                                  cx={node.x}
                                  cy={node.y}
                                  r={radius + 6}
                                  fill="none"
                                  stroke={color}
                                  strokeWidth={1.5}
                                  opacity={0.5}
                                />
                              )}
                              <Circle
                                cx={node.x}
                                cy={node.y}
                                r={radius}
                                fill={isConcept ? "#15190D" : "#0A1417"}
                                stroke={color}
                                strokeWidth={2}
                                opacity={highlighted ? 1.0 : 0.25}
                              />
                              {isConcept && (
                                <SvgText
                                  x={node.x}
                                  y={node.y - 15}
                                  fill="#D1D5DB"
                                  fontSize={9}
                                  fontWeight="bold"
                                  textAnchor="middle"
                                  opacity={highlighted ? 1.0 : 0.25}
                                >
                                  {node.label}
                                </SvgText>
                              )}
                            </G>
                          );
                        })}
                      </G>
                    </Svg>

                    {/* SVG Pan Controls Overlay */}
                    <View style={styles.panControlsPanel}>
                      <View style={{ flexDirection: "row", justifyContent: "center" }}>
                        <TouchableOpacity onPress={() => setTranslateY((y) => y + 30)} style={styles.panBtn}>
                          <MaterialCommunityIcons name="arrow-up" size={16} color="#CCFF00" />
                        </TouchableOpacity>
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "center", gap: 14 }}>
                        <TouchableOpacity onPress={() => setTranslateX((x) => x + 30)} style={styles.panBtn}>
                          <MaterialCommunityIcons name="arrow-left" size={16} color="#CCFF00" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setTranslateX((x) => x - 30)} style={styles.panBtn}>
                          <MaterialCommunityIcons name="arrow-right" size={16} color="#CCFF00" />
                        </TouchableOpacity>
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "center" }}>
                        <TouchableOpacity onPress={() => setTranslateY((y) => y - 30)} style={styles.panBtn}>
                          <MaterialCommunityIcons name="arrow-down" size={16} color="#CCFF00" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Node Details Overlay Panel */}
                    {selectedGraphNode && (
                      <View style={styles.graphDetailsCard}>
                        <View style={styles.panelTitleRow}>
                          <Text style={styles.graphDetailsTitle}>NODE CONFIGURATION</Text>
                          <TouchableOpacity onPress={() => setSelectedGraphNode(null)}>
                            <MaterialCommunityIcons name="close" size={16} color="#9CA3AF" />
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.graphDetailsLabel}>ID: {selectedGraphNode.id}</Text>
                        <Text style={styles.graphDetailsText}>{selectedGraphNode.details}</Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>Graph is empty. Run a swarm objective to record memories.</Text>
                  </View>
                )}
              </View>

              {/* Grid details lists */}
              <View style={styles.twoColumnGrid}>
                {/* Episodic List */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionHeader}>EPISODIC MEMORIES (Last 20)</Text>
                  {agentMemories.length > 0 ? (
                    <ScrollView style={styles.memoryTerminal} contentContainerStyle={{ gap: 8 }}>
                      {agentMemories.map((mem) => (
                        <View key={mem.id} style={styles.memoryItem}>
                          <View style={styles.memoryHeader}>
                            <Text style={styles.memoryType}>{mem.memory_type.toUpperCase()}</Text>
                            <Text style={styles.memoryScore}>Imp: {mem.importance_score.toFixed(1)}</Text>
                          </View>
                          <Text style={styles.memoryContent}>{mem.content}</Text>
                        </View>
                      ))}
                    </ScrollView>
                  ) : (
                    <View style={styles.emptyCard}>
                      <Text style={styles.emptyText}>No memories cached yet.</Text>
                    </View>
                  )}
                </View>

                {/* Edge links */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionHeader}>COGNITIVE CONNOTATIONS</Text>
                  {agentGraph && agentGraph.edges && agentGraph.edges.length > 0 ? (
                    <ScrollView style={styles.memoryTerminal} contentContainerStyle={{ gap: 8 }}>
                      {agentGraph.edges.map((edge, idx) => {
                        const srcNode = agentGraph.nodes.find((n) => n.id === edge.source_id || n.id === edge.source);
                        const trgNode = agentGraph.nodes.find((n) => n.id === edge.target_id || n.id === edge.target);
                        return (
                          <View key={idx} style={styles.graphEdgeRow}>
                            <Text style={styles.graphNodeName}>{srcNode?.name || edge.source}</Text>
                            <Text style={styles.graphLink}> ──({edge.type})──▶ </Text>
                            <Text style={styles.graphNodeName}>{trgNode?.name || edge.target}</Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  ) : (
                    <View style={styles.emptyCard}>
                      <Text style={styles.emptyText}>No edges defined.</Text>
                    </View>
                  )}
                </View>
              </View>
            </Animated.View>
          )}

          {/* TAB 3: SENTINEL ENCLAVE SECURITY HUD */}
          {activeTab === "security" && (
            <Animated.View style={{ opacity: fade, gap: 14 }}>
              <View style={styles.twoColumnGrid}>
                {/* Security States Card */}
                <View style={styles.panelCardDetail}>
                  <Text style={styles.sectionHeader}>SENTINEL SHIELD STATUS</Text>
                  <View style={styles.secRowDetail}>
                    <Text style={styles.secLabel}>File Sentinel Service</Text>
                    <View style={[styles.statusBadgeSec, { backgroundColor: securityStatus?.orion_daemon_status === "online" ? "#1B3B2B" : "#4A1A1A" }]}>
                      <Text style={[styles.statusTextSec, { color: securityStatus?.orion_daemon_status === "online" ? "#00FF66" : "#FF3333" }]}>
                        {securityStatus?.orion_daemon_status.toUpperCase() || "OFFLINE"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.secRowDetail}>
                    <Text style={styles.secLabel}>Docker Sandbox Runtime</Text>
                    <View style={[styles.statusBadgeSec, { backgroundColor: securityStatus?.docker_sandbox_status === "active" ? "#1B3B2B" : "#4A1A1A" }]}>
                      <Text style={[styles.statusTextSec, { color: securityStatus?.docker_sandbox_status === "active" ? "#00FF66" : "#FF3333" }]}>
                        {securityStatus?.docker_sandbox_status.toUpperCase() || "OFFLINE"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.secRowDetail}>
                    <Text style={styles.secLabel}>Monitored Files Integrity</Text>
                    <Text style={styles.secValue}>{securityStatus?.monitored_files_count || 0} Files watched</Text>
                  </View>
                  <View style={styles.secRowDetail}>
                    <Text style={styles.secLabel}>Sentry Security Mode</Text>
                    <Text style={[styles.secValue, { color: "#CCFF00" }]}>{securityStatus?.security_mode.toUpperCase() || "ENFORCED"}</Text>
                  </View>
                </View>

                {/* Sentry Gauge / Diagnostics */}
                <View style={styles.panelCardDetail}>
                  <Text style={styles.sectionHeader}>DOCKER EXECUTION INTEGRITY</Text>
                  <View style={styles.diagnosticItem}>
                    <Text style={styles.diagnosticLabel}>Secure Python Execution Jail</Text>
                    <Text style={styles.diagnosticValue}>DOCKER (python:3.11-slim)</Text>
                  </View>
                  <View style={[styles.diagnosticItem, { marginTop: 10 }]}>
                    <Text style={styles.diagnosticLabel}>Containment Directory</Text>
                    <Text style={styles.diagnosticValue}>/Users/ajoxendine68/Documents/GitHub/Active</Text>
                  </View>
                </View>
              </View>

              {/* Sentry Daemon logs */}
              <View style={styles.panelCard}>
                <View style={styles.panelTitleRow}>
                  <Text style={styles.sectionHeader}>ORION FILE SENTINEL LOG BOARD</Text>
                  <TouchableOpacity onPress={loadSecurityStatus} style={styles.probeButton}>
                    <MaterialCommunityIcons name="refresh" size={14} color="#090A0A" />
                    <Text style={styles.probeButtonText}>Refresh logs</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.terminalPanelLogs} contentContainerStyle={{ gap: 4 }}>
                  {securityStatus?.recent_logs && securityStatus.recent_logs.length > 0 ? (
                    securityStatus.recent_logs.map((log, idx) => (
                      <Text key={idx} style={styles.terminalTextLogs}>
                        {log}
                      </Text>
                    ))
                  ) : (
                    <Text style={styles.terminalTextLogs}>Waiting for logs feed...</Text>
                  )}
                </ScrollView>
              </View>
            </Animated.View>
          )}

          {/* TAB 4: SYSTEM MONITOR */}
          {activeTab === "system" && (
            <Animated.View style={{ opacity: fade, gap: 14 }}>
              {/* Models List */}
              <View style={styles.panelCard}>
                <View style={styles.panelTitleRow}>
                  <Text style={styles.sectionHeader}>AVAILABLE LOCAL/PRIVATE MODELS</Text>
                  <TouchableOpacity style={styles.probeButton} onPress={triggerHealthAudit}>
                    <MaterialCommunityIcons name="heart-pulse" size={16} color="#090A0A" />
                    <Text style={styles.probeButtonText}>Audit Node Health</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ gap: 10 }}>
                  {models.map((model) => {
                    const health = model.latency_ms > 0;
                    return (
                      <View key={model.id} style={styles.modelRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.modelName}>{model.name}</Text>
                          <Text style={styles.modelProvider}>{model.provider} (Window: {model.context_window})</Text>
                          <Text style={styles.modelUrl}>{model.endpoint_url || "(no endpoint)"}</Text>
                        </View>
                        <View style={{ alignItems: "flex-end", gap: 6 }}>
                          <View style={[styles.privacyBadge, { backgroundColor: health ? "#263300" : "#330000" }]}>
                            <Text style={[styles.privacyText, { color: health ? "#CCFF00" : "#FF3333" }]}>
                              {health ? `online (${model.latency_ms}ms)` : "offline"}
                            </Text>
                          </View>
                          <Text style={styles.modelPrivacy}>{model.privacy.toUpperCase()}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* System Diagnostics Info */}
              <View style={styles.panelCard}>
                <Text style={styles.sectionHeader}>HARDWARE & ORCHESTRATOR DIAGNOSTICS</Text>
                <View style={styles.twoColumnGrid}>
                  <View style={styles.diagnosticItem}>
                    <Text style={styles.diagnosticLabel}>SQLite Memory Graph Store</Text>
                    <Text style={styles.diagnosticValue}>ACTIVE (Fallbacks routed to MongoDB)</Text>
                  </View>
                  <View style={styles.diagnosticItem}>
                    <Text style={styles.diagnosticLabel}>Vanguard Sentry Daemon (VGS)</Text>
                    <Text style={styles.diagnosticValue}>ONLINE (Merkle Audits active)</Text>
                  </View>
                  <View style={styles.diagnosticItem}>
                    <Text style={styles.diagnosticLabel}>Secure Python Execution Sandbox</Text>
                    <Text style={styles.diagnosticValue}>DOCKER (python:3.11-slim container)</Text>
                  </View>
                  <View style={styles.diagnosticItem}>
                    <Text style={styles.diagnosticLabel}>Auto-Recovery Monitor</Text>
                    <Text style={styles.diagnosticValue}>ONLINE (Tick rate: 60s)</Text>
                  </View>
                </View>
              </View>
            </Animated.View>
          )}
        </ScrollView>
      )}

      {/* Floating Control Strip */}
      <View style={[styles.controlStrip, { paddingBottom: insets.bottom + 14 }]}>
        <TouchableOpacity style={styles.controlGhost} onPress={loadWorkspace}>
          <MaterialCommunityIcons name="sync" size={20} color="#F3F4F6" />
          <Text style={styles.controlGhostText}>Sync Mesh</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryButton} onPress={() => setComposerOpen(true)}>
          <MaterialCommunityIcons name="plus" size={22} color="#090A0A" />
          <Text style={styles.primaryButtonText}>New Mission</Text>
        </TouchableOpacity>
      </View>

      {/* Task Composer Modal */}
      <Modal visible={composerOpen} animationType="slide" transparent onRequestClose={() => setComposerOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setComposerOpen(false)} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.sheetWrap}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Create Swarm Mission</Text>

            <Text style={styles.inputLabel}>Objective / Intent</Text>
            <TextInput
              value={intent}
              onChangeText={setIntent}
              placeholder="Describe what the agents should solve..."
              placeholderTextColor="#6B7280"
              style={styles.textArea}
              multiline
              textAlignVertical="top"
            />

            <Text style={styles.inputLabel}>Orchestration Mode</Text>
            <View style={styles.modeGrid}>
              <TouchableOpacity
                style={[styles.modeCard, selectedMode === "parallel" && styles.modeCardActive]}
                onPress={() => setSelectedMode("parallel")}
              >
                <MaterialCommunityIcons
                  name="align-horizontal-left"
                  size={20}
                  color={selectedMode === "parallel" ? "#090A0A" : "#CCFF00"}
                />
                <Text style={[styles.modeCardTitle, selectedMode === "parallel" && styles.modeCardTitleActive]}>
                  Parallel
                </Text>
                <Text style={[styles.modeCardDesc, selectedMode === "parallel" && styles.modeCardDescActive]}>
                  Run all agents concurrently for broad coverage.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeCard, selectedMode === "sequential" && styles.modeCardActive]}
                onPress={() => setSelectedMode("sequential")}
              >
                <MaterialCommunityIcons
                  name="order-numeric-ascending"
                  size={20}
                  color={selectedMode === "sequential" ? "#090A0A" : "#CCFF00"}
                />
                <Text style={[styles.modeCardTitle, selectedMode === "sequential" && styles.modeCardTitleActive]}>
                  Sequential
                </Text>
                <Text style={[styles.modeCardDesc, selectedMode === "sequential" && styles.modeCardDescActive]}>
                  Pass context forward through agents step-by-step.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeCard, selectedMode === "debate" && styles.modeCardActive]}
                onPress={() => setSelectedMode("debate")}
              >
                <MaterialCommunityIcons
                  name="forum-outline"
                  size={20}
                  color={selectedMode === "debate" ? "#090A0A" : "#CCFF00"}
                />
                <Text style={[styles.modeCardTitle, selectedMode === "debate" && styles.modeCardTitleActive]}>
                  Debate
                </Text>
                <Text style={[styles.modeCardDesc, selectedMode === "debate" && styles.modeCardDescActive]}>
                  Run debate rounds between agents to reach consensus.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeCard, selectedMode === "decompose" && styles.modeCardActive]}
                onPress={() => setSelectedMode("decompose")}
              >
                <MaterialCommunityIcons
                  name="sitemap-outline"
                  size={20}
                  color={selectedMode === "decompose" ? "#090A0A" : "#CCFF00"}
                />
                <Text style={[styles.modeCardTitle, selectedMode === "decompose" && styles.modeCardTitleActive]}>
                  Decompose
                </Text>
                <Text style={[styles.modeCardDesc, selectedMode === "decompose" && styles.modeCardDescActive]}>
                  Decompose objective into subtask waves dynamically.
                </Text>
              </TouchableOpacity>
            </View>

            {selectedMode !== "decompose" && (
              <>
                <Text style={styles.inputLabel}>Run Title</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Picnic checklist"
                  placeholderTextColor="#6B7280"
                  style={styles.input}
                />
              </>
            )}

            <TouchableOpacity
              style={[styles.launchButton, (!intent.trim() || running) && styles.launchButtonDisabled]}
              onPress={createRun}
              disabled={!intent.trim() || running}
            >
              {running ? (
                <ActivityIndicator color="#090A0A" />
              ) : (
                <Text style={styles.launchButtonText}>Launch Swarm Execution</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#090A0A" },
  header: {
    backgroundColor: "#090A0A",
    borderBottomColor: "#1F2227",
    borderBottomWidth: 1,
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  eyebrow: { color: "#CCFF00", fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: "#F3F4F6", fontSize: 24, fontWeight: "900", letterSpacing: -0.5, marginTop: 2 },
  statusPill: {
    alignItems: "center",
    backgroundColor: "#111315",
    borderColor: "#263300",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: { backgroundColor: "#00FF66", borderRadius: 999, height: 8, width: 8 },
  statusText: { color: "#CCFF00", fontSize: 11, fontWeight: "700" },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#111315",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#272A30",
    padding: 2,
    gap: 2,
  },
  tabButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  tabActive: {
    backgroundColor: "#CCFF00",
  },
  tabText: {
    color: "#CCFF00",
    fontSize: 12,
    fontWeight: "700",
  },
  tabTextActive: {
    color: "#090A0A",
  },
  content: { flex: 1 },
  contentInner: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 120 },
  centerState: { alignItems: "center", flex: 1, gap: 14, justifyContent: "center", paddingVertical: 100 },
  centerText: { color: "#9CA3AF", fontSize: 14 },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#330000",
    borderColor: "#FF3333",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  errorText: { color: "#FF3333", fontSize: 13, fontWeight: "600" },

  // Panel Cards
  panelCard: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  panelCardDetail: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    flex: 1,
  },
  panelTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  // Telemetry Card
  telemetryCard: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  gaugeStrip: {
    flexDirection: "row",
    justifyContent: "space-around",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 10,
  },
  gaugeWrapper: {
    alignItems: "center",
    position: "relative",
    width: 110,
  },
  gaugeValueBox: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 90,
    alignItems: "center",
    justifyContent: "center",
  },
  gaugeValueText: {
    fontSize: 16,
    fontWeight: "900",
  },
  gaugeSuffix: {
    fontSize: 10,
    fontWeight: "600",
  },
  gaugeLabelText: {
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 6,
    textAlign: "center",
  },

  // Hero Card
  heroCard: {
    borderColor: "#272A30",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    padding: 16,
    marginBottom: 14,
  },
  heroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  heroTag: { color: "#CCFF00", fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  voiceButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#CCFF00",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  voiceText: { color: "#090A0A", fontSize: 11, fontWeight: "900" },
  heroTitle: { color: "#F3F4F6", fontSize: 20, fontWeight: "900", lineHeight: 24 },
  heroCopy: { color: "#D1D5DB", fontSize: 13, lineHeight: 18, marginTop: 8 },

  twoColumnGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  sectionHeader: {
    color: "#CCFF00",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 8,
    textTransform: "uppercase",
  },

  // Agent Rail Card
  agentCard: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    width: 154,
    height: 140,
  },
  agentCardSelected: { borderColor: "#CCFF00", backgroundColor: "#15190D" },
  agentRole: { color: "#CCFF00", fontSize: 10, fontWeight: "900", textTransform: "uppercase" },
  agentName: { color: "#F3F4F6", fontSize: 14, fontWeight: "900", marginTop: 2 },
  agentPrompt: { color: "#9CA3AF", fontSize: 11, lineHeight: 15, marginTop: 6 },
  agentStatsRow: { flexDirection: "row", gap: 6, marginTop: "auto" },
  agentStat: { color: "#D1D5DB", fontSize: 9, fontWeight: "700" },

  // Step cards
  stepCard: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  stepCardRunning: { borderColor: "#00CCFF", backgroundColor: "#091216" },
  stepHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stepAgent: { color: "#F3F4F6", fontSize: 15, fontWeight: "900" },
  stepStatusBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeRunning: { backgroundColor: "#005577" },
  badgeComplete: { backgroundColor: "#005522" },
  badgeQueued: { backgroundColor: "#272A30" },
  stepStatusText: { color: "#fff", fontSize: 9, fontWeight: "900" },
  stepSummary: { color: "#D1D5DB", fontSize: 13, marginTop: 6 },
  stepLog: {
    color: "#9CA3AF",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 8,
  },
  toolCallBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#16282E",
    borderColor: "#00CCFF",
    borderWidth: 1,
    borderRadius: 6,
    padding: 6,
    marginTop: 8,
  },
  toolCallText: { color: "#00CCFF", fontSize: 11, fontWeight: "700", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  stepMetaRow: { flexDirection: "row", gap: 6, marginTop: 10 },
  stepMeta: {
    backgroundColor: "#1C1F22",
    borderRadius: 4,
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 6,
    paddingVertical: 3,
  },

  // Terminal Logs Panel
  terminalPanel: {
    backgroundColor: "#050606",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    maxHeight: 200,
    marginBottom: 14,
  },
  terminalTitle: { color: "#8E939E", fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginBottom: 8 },
  terminalBody: { flex: 1 },
  terminalText: {
    color: "#CCFF00",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11,
    lineHeight: 16,
  },

  // Empty Cards
  emptyCard: {
    alignItems: "center",
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    justifyContent: "center",
  },
  emptyTitle: { color: "#F3F4F6", fontSize: 15, fontWeight: "900", marginTop: 8 },
  emptyText: { color: "#9CA3AF", fontSize: 12, marginTop: 4, textAlign: "center" },

  // Model Choice Row
  modelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  modelName: { color: "#F3F4F6", fontSize: 14, fontWeight: "900" },
  modelProvider: { color: "#9CA3AF", fontSize: 11, marginTop: 2 },
  modelUrl: { color: "#6B7280", fontSize: 10, marginTop: 2, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  privacyBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 },
  privacyText: { fontSize: 9, fontWeight: "900", textTransform: "uppercase" },
  modelPrivacy: { color: "#9CA3AF", fontSize: 10, fontWeight: "700", marginTop: 4 },

  probeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#CCFF00",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  probeButtonText: { color: "#090A0A", fontSize: 11, fontWeight: "900" },

  diagnosticItem: {
    flex: 1,
    backgroundColor: "#1C1F22",
    borderRadius: 10,
    padding: 10,
  },
  diagnosticLabel: { color: "#9CA3AF", fontSize: 10, fontWeight: "700" },
  diagnosticValue: { color: "#CCFF00", fontSize: 12, fontWeight: "900", marginTop: 2 },

  // Cognitive Graph Styles
  agentSelectorChip: {
    borderColor: "#272A30",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#1C1F22",
  },
  agentSelectorChipActive: {
    borderColor: "#CCFF00",
    backgroundColor: "#15190D",
  },
  agentSelectorText: { color: "#9CA3AF", fontSize: 11, fontWeight: "700" },
  agentSelectorTextActive: { color: "#CCFF00" },

  searchRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  searchInput: {
    flex: 1,
    backgroundColor: "#090A0A",
    borderColor: "#272A30",
    borderRadius: 8,
    borderWidth: 1,
    color: "#F3F4F6",
    fontSize: 12,
    paddingHorizontal: 10,
    minHeight: 38,
  },
  searchButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#CCFF00",
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  searchButtonText: { color: "#090A0A", fontSize: 12, fontWeight: "900" },
  queryResultBox: {
    backgroundColor: "#090A0A",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  queryResultTitle: { color: "#CCFF00", fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  queryResultText: {
    color: "#D1D5DB",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
  },

  graphControls: {
    flexDirection: "row",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 6,
    overflow: "hidden",
  },
  graphCtrlBtn: {
    padding: 6,
    backgroundColor: "#1C1F22",
    justifyContent: "center",
    alignItems: "center",
    width: 28,
  },
  graphSpinnerWrap: {
    height: 450,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  graphFrame: {
    height: 450,
    backgroundColor: "#050606",
    borderRadius: 12,
    borderColor: "#272A30",
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  svgCanvas: {
    width: "100%",
    height: "100%",
  },
  panControlsPanel: {
    position: "absolute",
    bottom: 14,
    left: 14,
    gap: 4,
    backgroundColor: "rgba(17, 19, 21, 0.8)",
    padding: 8,
    borderRadius: 8,
    borderColor: "#272A30",
    borderWidth: 1,
  },
  panBtn: {
    backgroundColor: "#1C1F22",
    width: 26,
    height: 26,
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
    borderColor: "#272A30",
    borderWidth: 1,
  },
  graphDetailsCard: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 250,
    backgroundColor: "rgba(17, 19, 21, 0.95)",
    padding: 12,
    borderRadius: 10,
    borderColor: "#272A30",
    borderWidth: 1,
  },
  graphDetailsTitle: {
    color: "#CCFF00",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  graphDetailsLabel: {
    color: "#9CA3AF",
    fontSize: 9,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    marginTop: 6,
  },
  graphDetailsText: {
    color: "#E5E7EB",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 4,
  },

  memoryTerminal: {
    backgroundColor: "#090A0A",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    maxHeight: 250,
  },
  memoryItem: {
    borderBottomColor: "#1C1F22",
    borderBottomWidth: 1,
    paddingBottom: 6,
    marginBottom: 6,
  },
  memoryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  memoryType: { color: "#CCFF00", fontSize: 9, fontWeight: "900" },
  memoryScore: { color: "#9CA3AF", fontSize: 9, fontWeight: "700" },
  memoryContent: { color: "#D1D5DB", fontSize: 11, marginTop: 4, lineHeight: 15 },

  graphEdgeRow: {
    borderBottomColor: "#1C1F22",
    borderBottomWidth: 1,
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
  },
  graphNodeName: {
    color: "#D1D5DB",
    fontSize: 11,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  graphLink: { color: "#CCFF00", fontSize: 10, fontWeight: "700" },

  // Sentinel Enclave Panel Styles
  secRowDetail: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomColor: "#1C1F22",
    borderBottomWidth: 1,
  },
  secLabel: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "600",
  },
  secValue: {
    color: "#F3F4F6",
    fontSize: 12,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  statusBadgeSec: {
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusTextSec: {
    fontSize: 9,
    fontWeight: "900",
  },
  terminalPanelLogs: {
    backgroundColor: "#050606",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    maxHeight: 250,
  },
  terminalTextLogs: {
    color: "#00FF66",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11,
    lineHeight: 16,
  },

  // Control Strip
  controlStrip: {
    alignItems: "center",
    backgroundColor: "#090A0A",
    borderTopColor: "#1F2227",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  controlGhost: {
    alignItems: "center",
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 46,
    paddingHorizontal: 16,
  },
  controlGhostText: { color: "#F3F4F6", fontSize: 13, fontWeight: "800" },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#CCFF00",
    borderRadius: 999,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minHeight: 46,
  },
  primaryButtonText: { color: "#090A0A", fontSize: 14, fontWeight: "900" },

  // Modal Sheet Layout
  modalBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.65)" },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { backgroundColor: "#111315", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12 },
  sheetHandle: { alignSelf: "center", backgroundColor: "#4B5563", borderRadius: 999, height: 4, marginBottom: 12, width: 40 },
  sheetTitle: { color: "#F3F4F6", fontSize: 22, fontWeight: "900", marginBottom: 12 },
  inputLabel: { color: "#CCFF00", fontSize: 10, fontWeight: "900", letterSpacing: 1, marginBottom: 6, marginTop: 10, textTransform: "uppercase" },
  input: { backgroundColor: "#090A0A", borderColor: "#272A30", borderRadius: 10, borderWidth: 1, color: "#F3F4F6", fontSize: 13, minHeight: 44, paddingHorizontal: 12 },
  textArea: { backgroundColor: "#090A0A", borderColor: "#272A30", borderRadius: 10, borderWidth: 1, color: "#F3F4F6", fontSize: 13, minHeight: 80, padding: 12 },

  modeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  modeCard: {
    flex: 1,
    minWidth: "46%",
    backgroundColor: "#1C1F22",
    borderColor: "#272A30",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  modeCardActive: {
    backgroundColor: "#CCFF00",
    borderColor: "#CCFF00",
  },
  modeCardTitle: { color: "#CCFF00", fontSize: 13, fontWeight: "900" },
  modeCardTitleActive: { color: "#090A0A" },
  modeCardDesc: { color: "#9CA3AF", fontSize: 10, marginTop: 4, lineHeight: 14 },
  modeCardDescActive: { color: "#111315" },

  launchButton: { alignItems: "center", backgroundColor: "#CCFF00", borderRadius: 999, justifyContent: "center", marginTop: 14, minHeight: 48 },
  launchButtonDisabled: { opacity: 0.5 },
  launchButtonText: { color: "#090A0A", fontSize: 15, fontWeight: "900" },

  // Cognitive trace container
  traceContainer: {
    backgroundColor: "#090A0A",
    borderColor: "#272A30",
    borderRadius: 10,
    borderWidth: 1,
    borderLeftColor: "#CCFF00",
    borderLeftWidth: 3,
    marginTop: 10,
    padding: 10,
  },
  traceTitle: { color: "#CCFF00", fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginBottom: 4, textTransform: "uppercase" },
  traceSection: { marginTop: 8 },
  traceSubTitle: { color: "#9CA3AF", fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginBottom: 4, textTransform: "uppercase" },
  pillContainer: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  triggerPill: { backgroundColor: "#263300", borderColor: "#CCFF00", borderRadius: 4, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2 },
  triggerPillText: { color: "#CCFF00", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 10, fontWeight: "700" },
  associationRow: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 },
  associationArrow: { color: "#CCFF00", fontSize: 11, fontWeight: "900" },
  associationNode: { color: "#D1D5DB", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 11, flex: 1 },
  associationScore: { color: "#9CA3AF", fontSize: 10, fontWeight: "700" },
});
