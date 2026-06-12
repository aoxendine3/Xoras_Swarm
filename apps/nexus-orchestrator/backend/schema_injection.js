// Swarm Orchestrator Schema Injection Payload

const dbName = 'nexus';
db = db.getSiblingDB(dbName);

print(">>> Dropping existing obsolete collections...");
db.agents.drop();
db.swarms.drop();
db.task_executions.drop();

print(">>> Injecting agents collection (Polymorphic Pattern)...");
db.createCollection("agents", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["agent_id", "status", "deployment_node"],
      properties: {
        agent_id: { bsonType: "string", description: "must be a string and is required" },
        status: { enum: ["IDLE", "ACTIVE", "ERROR", "TERMINATED"], description: "must be a valid status" },
        deployment_node: { bsonType: "string" },
        // Polymorphic fields
        voice_model_id: { bsonType: "string" },
        vision_threshold: { bsonType: "double" },
        llm_provider: { bsonType: "string" }
      }
    }
  },
  validationLevel: "strict",
  validationAction: "error"
});

print(">>> Injecting swarms collection (Extended Reference Pattern)...");
db.createCollection("swarms", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["swarm_id", "objective", "assigned_agents"],
      properties: {
        swarm_id: { bsonType: "string" },
        objective: { bsonType: "string" },
        assigned_agents: {
          bsonType: "array",
          description: "Caches top-level agent status to prevent expensive $lookup operations",
          items: {
            bsonType: "object",
            required: ["agent_id", "status"],
            properties: {
              agent_id: { bsonType: "string" },
              status: { bsonType: "string" }
            }
          }
        }
      }
    }
  }
});

print(">>> Injecting task_executions collection (Document Versioning Pattern)...");
db.createCollection("task_executions", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["task_id", "version", "state", "log_payload"],
      properties: {
        task_id: { bsonType: "string" },
        version: { bsonType: "int", description: "Versioning prevents unbounded array explosion" },
        state: { bsonType: "string" },
        log_payload: { bsonType: "string" }
      }
    }
  }
});

print(">>> Building Optimization Indexes...");
db.agents.createIndex({ agent_id: 1 }, { unique: true });
db.agents.createIndex({ status: 1, deployment_node: 1 });
db.swarms.createIndex({ swarm_id: 1 }, { unique: true });
db.task_executions.createIndex({ task_id: 1, version: -1 }, { unique: true });

print(">>> Schema hardening sequence complete.");
