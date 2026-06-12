#!/usr/bin/env python3
import sys
import time
import random

class Agent:
    def __init__(self, name, category, role, success_phrase):
        self.name = name
        self.category = category
        self.role = role
        self.success_phrase = success_phrase

class SwarmSimulator:
    def __init__(self):
        self.cash_balance = 50000
        self.demurrage_rate = 0.02
        self.flourishing_index = 72.5
        self.gini_coefficient = 0.42
        self.agents = self.load_representative_agents()

    def load_representative_agents(self):
        return [
            Agent("SYS.002", "Architecture", "Attestation & State DB", "attesting and writing updated well-being parameters to the ledger"),
            Agent("SEC.014", "Security", "Threat Evasion", "deploying transaction dampeners to freeze high-leverage speculation loops"),
            Agent("FIN.030", "Treasury", "Circulation Control", "applying demurrage penalty on idle corporate reserves to force cash flow"),
            Agent("LOG.053", "Logistics", "Targeted Delivery", "routing physical supply lines to low-HFI regional coordinates"),
            Agent("OPS.057", "DevOps", "EDI Transform", "translating and compiling transaction formatting schemas"),
            Agent("LEG.076", "Legal", "Compliance", "filing regulatory notices to defend local cooperative assets"),
            Agent("MKT.086", "CS", "Sentiment Retainage", "monitoring client well-being indexes to adjust community resources"),
            Agent("INT.117", "OSINT", "Ecological Monitor", "scraping satellite data to audit resource regeneration rates")
        ]

    def print_header(self):
        print("\033[95m=======================================================================\033[0m")
        print("\033[96m              SWARM-117: REGENERATIVE STEWARDSHIP SIMULATOR            \033[0m")
        print("\033[95m=======================================================================\033[0m")
        print(f"System State: Cash: ${self.cash_balance:,} | Demurrage: {self.demurrage_rate*100}% | HFI: {self.flourishing_index}/100 | Gini: {self.gini_coefficient}")
        print("\033[95m-----------------------------------------------------------------------\033[0m")

    def run_event(self, event_name):
        print(f"\n\033[91m[EVENT SHOCK] Triggering: {event_name}...\033[0m")
        time.sleep(1)
        
        # Determine sequence of agent activations
        if event_name == "Speculative Bubble":
            self.gini_coefficient += 0.12
            self.flourishing_index -= 5.0
            print("Status: Speculators hoarding currency. Leverage indices rising.")
            activations = ["SEC.014", "FIN.030", "SYS.002"]
        elif event_name == "Resource Deficit":
            self.cash_balance -= 8000
            self.flourishing_index -= 12.0
            print("Status: Regional shortages reported in essential goods.")
            activations = ["INT.117", "LOG.053", "LEG.076"]
        elif event_name == "Compliance Drift":
            self.gini_coefficient -= 0.02
            print("Status: System check matching transaction logs against boundaries.")
            activations = ["SYS.002", "OPS.057", "MKT.086"]

        for name in activations:
            agent = next(a for a in self.agents if a.name == name)
            print(f"\n\033[92m[{agent.name} ACTIVED] - Role: {agent.role}\033[0m")
            time.sleep(0.8)
            print(f"  Action: Deployed and {agent.success_phrase}.")
            
            # Apply state changes
            if name == "SEC.014":
                self.gini_coefficient -= 0.08
                print("  Effect: Speculative channels dampened. Gini coefficient lowered.")
            elif name == "FIN.030":
                self.cash_balance += 2000
                print("  Effect: Demurrage penalty executed. Capital forced back to circulation.")
            elif name == "LOG.053":
                self.flourishing_index += 8.0
                print("  Effect: Targeted supplies successfully routed. HFI index stabilized.")
            elif name == "INT.117":
                print("  Effect: Ecological boundaries mapped. Safety zones locked.")
            elif name == "LEG.076":
                print("  Effect: Force Majeure protection registered. Claims paused.")

        time.sleep(1)
        print("\n\033[93m[SWARM SUMMARY] System stabilized autonomously.\033[0m")
        print(f"Updated State: Cash: ${self.cash_balance:,} | HFI: {self.flourishing_index}/100 | Gini: {self.gini_coefficient:.2f}")

    def interactive_loop(self):
        while True:
            self.print_header()
            print("Select Event Shock to deploy Swarm-117:")
            print("1) Speculative Bubble (Triggers SEC/FIN stabilization)")
            print("2) Resource Deficit (Triggers INT/LOG targeted supply)")
            print("3) Compliance Drift (Triggers SYS/OPS consistency checks)")
            print("4) Exit")
            choice = input("\nChoose option: ").strip()
            if choice == "1":
                self.run_event("Speculative Bubble")
            elif choice == "2":
                self.run_event("Resource Deficit")
            elif choice == "3":
                self.run_event("Compliance Drift")
            elif choice == "4":
                print("\nExiting. Swarm returning to standby.")
                break
            else:
                print("\nInvalid choice. Try again.")
            print("\n" + "="*50 + "\n")

if __name__ == "__main__":
    sim = SwarmSimulator()
    sim.interactive_loop()
