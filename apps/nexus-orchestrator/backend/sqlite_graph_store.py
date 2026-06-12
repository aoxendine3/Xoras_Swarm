"""
sqlite_graph_store.py — Lightweight SQLite-backed Semantic Graph Memory Store.
Manages nodes, edges, and memory documents with vector cosine-similarity
and relational graph activation boosts.
"""
import sqlite3
import json
import logging
import uuid
import math
import re
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)

class SQLiteGraphMemoryStore:
    def __init__(self, db_path: str = "agent_knowledge_graph.db"):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self):
        return sqlite3.connect(self.db_path)

    def _init_db(self):
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Nodes represent files, agents, concepts, or execution runs
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS nodes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                type TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """)

            # Edges represent relationships between nodes (e.g. edits, defines, depends_on)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS edges (
                source_id TEXT NOT NULL,
                target_id TEXT NOT NULL,
                type TEXT NOT NULL,
                weight REAL DEFAULT 1.0,
                created_at TEXT NOT NULL,
                PRIMARY KEY (source_id, target_id, type),
                FOREIGN KEY (source_id) REFERENCES nodes(id),
                FOREIGN KEY (target_id) REFERENCES nodes(id)
            )
            """)

            # Memories represent the raw episodic/semantic logs
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS memories (
                id TEXT PRIMARY KEY,
                agent_id TEXT NOT NULL,
                run_id TEXT NOT NULL,
                content TEXT NOT NULL,
                importance_score REAL DEFAULT 0.0,
                embedding TEXT, -- JSON string representing the float list
                created_at TEXT NOT NULL
            )
            """)

            # Many-to-many relationship mapping memories to entity nodes
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS memory_nodes (
                memory_id TEXT NOT NULL,
                node_id TEXT NOT NULL,
                PRIMARY KEY (memory_id, node_id),
                FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
                FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE CASCADE
            )
            """)
            
            # Index for fast target_id lookups in edges (spreading activation)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id)")
            conn.commit()
            logger.info(f"SQLite Graph Database initialized at {self.db_path}")

    def add_node(self, node_id: str, name: str, node_type: str) -> str:
        """Create a node or update it if it already exists."""
        now = datetime.now(timezone.utc).isoformat()
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "INSERT INTO nodes (id, name, type, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
                (node_id, name, node_type, now)
            )
            conn.commit()
        return node_id

    def add_edge(self, source_id: str, target_id: str, edge_type: str, weight: float = 1.0):
        """Create a relational edge between two nodes."""
        now = datetime.now(timezone.utc).isoformat()
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "INSERT INTO edges (source_id, target_id, type, weight, created_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(source_id, target_id, type) DO UPDATE SET weight=excluded.weight",
                (source_id, target_id, edge_type, weight, now)
            )
            conn.commit()

    def store_memory(
        self,
        agent_id: str,
        run_id: str,
        content: str,
        importance_score: float,
        embedding: List[float],
        related_entities: List[Dict[str, str]]
    ) -> str:
        """
        Store a memory in SQLite, auto-creating nodes and linking them.
        related_entities: List of dicts, e.g. [{"id": "server.py", "name": "server.py", "type": "file"}]
        """
        mem_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        embedding_json = json.dumps(embedding) if embedding else None

        with self._get_connection() as conn:
            cursor = conn.cursor()
            # 1. Insert memory
            cursor.execute(
                "INSERT INTO memories (id, agent_id, run_id, content, importance_score, embedding, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (mem_id, agent_id, run_id, content, importance_score, embedding_json, now)
            )

            # 2. Process related entities and link them
            for entity in related_entities:
                entity_id = entity["id"]
                cursor.execute(
                    "INSERT INTO nodes (id, name, type, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
                    (entity_id, entity["name"], entity["type"], now)
                )
                cursor.execute(
                    "INSERT OR IGNORE INTO memory_nodes (memory_id, node_id) VALUES (?, ?)",
                    (mem_id, entity_id)
                )
            conn.commit()

        logger.debug(f"SQLite Graph Memory stored: {mem_id} linked to {len(related_entities)} nodes")
        return mem_id

    def recall_memories(
        self,
        agent_id: str,
        query: str,
        query_embedding: List[float],
        limit: int = 5
    ) -> List[Dict[str, Any]]:
        """
        Retrieve memories using a hybrid of vector similarity and graph activation boosts.
        Uses a 2-hop Spreading Activation BFS traversal with decay to find related nodes in the semantic graph.
        """
        # Parse potential node mentions in the query (e.g. file names)
        potential_mentions = set(re.findall(r"\w+\.(?:py|js|ts|json)", query) + re.findall(r"\b[A-Z][A-Z0-9_]{3,}\b", query))

        # Spreading activation setup
        activated_nodes = {node: 1.0 for node in potential_mentions}
        decay_factor = 0.5
        current_frontier = set(potential_mentions)

        with self._get_connection() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()

            # Execute 2 hops of spreading activation if we have starting nodes
            if current_frontier:
                for hop in range(2):
                    if not current_frontier:
                        break
                    placeholders = ",".join("?" for _ in current_frontier)
                    
                    # Query both incoming and outgoing edges connecting to current frontier nodes
                    cursor.execute(
                        f"SELECT source_id, target_id, weight FROM edges WHERE source_id IN ({placeholders}) OR target_id IN ({placeholders})",
                        list(current_frontier) + list(current_frontier)
                    )
                    edges = cursor.fetchall()
                    
                    next_frontier = set()
                    for edge in edges:
                        src, tgt, weight = edge["source_id"], edge["target_id"], edge["weight"]
                        # Propagate activation score from source to target
                        if src in current_frontier and tgt not in activated_nodes:
                            score = activated_nodes[src] * weight * decay_factor
                            activated_nodes[tgt] = max(activated_nodes.get(tgt, 0.0), score)
                            next_frontier.add(tgt)
                        # Propagate activation score from target to source (undirected traversal)
                        if tgt in current_frontier and src not in activated_nodes:
                            score = activated_nodes[tgt] * weight * decay_factor
                            activated_nodes[src] = max(activated_nodes.get(src, 0.0), score)
                            next_frontier.add(src)
                    current_frontier = next_frontier

            # 1. Fetch memories for this agent
            cursor.execute(
                "SELECT id, content, importance_score, embedding, created_at, run_id FROM memories WHERE agent_id = ?",
                (agent_id,)
            )
            rows = cursor.fetchall()
            if not rows:
                return [], activated_nodes

            results = []
            for row in rows:
                content = row["content"]
                importance = row["importance_score"]
                created_at = row["created_at"]
                run_id = row["run_id"]
                mem_id = row["id"]
                
                # Compute vector similarity
                similarity = 0.0
                row_emb_json = row["embedding"]
                if query_embedding and row_emb_json:
                    row_emb = json.loads(row_emb_json)
                    similarity = self._cosine_similarity(query_embedding, row_emb)

                # Fetch nodes connected to this memory
                cursor.execute(
                    "SELECT node_id FROM memory_nodes WHERE memory_id = ?",
                    (mem_id,)
                )
                linked_nodes = [r["node_id"] for r in cursor.fetchall()]

                # Calculate graph activation boost using the spreading activation score of the linked nodes!
                boost_sum = sum(activated_nodes.get(node, 0.0) for node in linked_nodes)
                graph_boost = min(boost_sum * 0.15, 0.45)

                # Hybrid scoring formula: 60% semantic vector, 25% graph boost, 15% static importance
                hybrid_score = (similarity * 0.60) + (graph_boost * 0.25) + (importance * 0.15)

                results.append({
                    "content": content,
                    "created_at": created_at,
                    "run_id": run_id,
                    "importance_score": importance,
                    "hybrid_score": hybrid_score,
                    "linked_nodes": linked_nodes
                })

            # Sort by hybrid score descending
            ranked = sorted(results, key=lambda x: x["hybrid_score"], reverse=True)[:limit]
            return ranked, activated_nodes

    def _cosine_similarity(self, v1: List[float], v2: List[float]) -> float:
        if not v1 or not v2 or len(v1) != len(v2):
            return 0.0
        dot_prod = sum(a * b for a, b in zip(v1, v2))
        mag1 = math.sqrt(sum(a * a for a in v1))
        mag2 = math.sqrt(sum(b * b for b in v2))
        if mag1 == 0.0 or mag2 == 0.0:
            return 0.0
        return dot_prod / (mag1 * mag2)
