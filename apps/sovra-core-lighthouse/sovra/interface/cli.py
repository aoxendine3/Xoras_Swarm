import sys

print("\n" + "═" * 70)
print("   ANTI_GRAVITY SOVEREIGN INTELLIGENCE (v5.0)")
print("   Connected to local agents • Type 'help' for commands")
print("═" * 70)

while True:
    try:
        user_input = input("\n[IN]: ").strip()
        
        if user_input.lower() in ['exit', 'quit', 'bye']:
            print("System standing down. Goodbye.")
            break
            
        if not user_input:
            continue

        print("[Thinking...]")

        # Basic agent routing
        if "who are you" in user_input.lower():
            print("[OUT]: I am Xoras, your sovereign multi-agent system.")
        elif "status" in user_input.lower():
            print("[OUT]: All agents nominal. LEX CORE active.")
        elif "aurelius" in user_input.lower():
            print("[OUT]: Aurelius online. Ready for alignment check.")
        elif "help" in user_input.lower():
            print("[OUT]: Available: status, who are you, aurelius, lexcore")
        else:
            print("[OUT]: Message received. Routing to swarm...")
            print("   (Full agent response would appear here)")
            
    except KeyboardInterrupt:
        print("\nExiting...")
        break
