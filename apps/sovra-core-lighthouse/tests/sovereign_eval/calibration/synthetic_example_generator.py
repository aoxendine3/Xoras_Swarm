import os
import json
from datetime import datetime

class SyntheticExampleGenerator:
    def __init__(self, store_path='tests/sovereign_eval/calibration/adapter_store/'):
        self.store_path = store_path
        os.makedirs(self.store_path, exist_ok=True)
        self.file_path = os.path.join(self.store_path, 'training_curriculum.jsonl')

    def generate(self, entity: str, domain: str, wrong_answer: str, correct_answer: str, source_url: str = None):
        record = {
            "instruction": f"What is {entity}?",
            "input": "",
            "output": correct_answer,
            "domain": domain,
            "rarity": 0.99, # assumed high for synthesis
            "source": source_url or "inference_failure",
            "wrong_answer_context": wrong_answer,
            "generated_at": datetime.utcnow().isoformat()
        }
        with open(self.file_path, 'a') as f:
            f.write(json.dumps(record) + '\n')
        return record

    def seed_failures(self):
        seeds = [
            ("CMS Spread Option", "finance", "A type of spread.", "A derivative where the payoff depends on the spread between two CMS (Constant Maturity Swap) rates, typically used in interest rate structured products."),
            ("ABCP Conduit", "finance", "A pipe.", "Asset-Backed Commercial Paper conduit — a special purpose vehicle that issues short-term CP backed by longer-term financial assets like trade receivables."),
            ("Quanto Total Return Swap", "finance", "A swap of quantum assets.", "A total return swap where the underlying asset is denominated in one currency but the swap is settled in another, eliminating FX exposure for the receiver.")
        ]
        for e, d, w, c in seeds:
            self.generate(e, d, w, c)

if __name__ == '__main__':
    gen = SyntheticExampleGenerator()
    gen.seed_failures()
    print("Seeded synthetic curriculum.")
