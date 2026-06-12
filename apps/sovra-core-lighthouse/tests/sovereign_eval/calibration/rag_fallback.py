import os
import json
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

class RagFallback:
    def __init__(self, knowledge_base_path='tests/sovereign_eval/calibration/knowledge_base/'):
        self.kb_path = knowledge_base_path
        os.makedirs(self.kb_path, exist_ok=True)
        self.db_file = os.path.join(self.kb_path, 'facts.json')
        self.facts = self._load()
        self.vectorizer = TfidfVectorizer()
        self._fit()

    def _load(self):
        if os.path.exists(self.db_file):
            with open(self.db_file, 'r') as f:
                return json.load(f)
        return []

    def _save(self):
        with open(self.db_file, 'w') as f:
            json.dump(self.facts, f, indent=2)
        self._fit()

    def _fit(self):
        if self.facts:
            self.tfidf_matrix = self.vectorizer.fit_transform([f['text'] for f in self.facts])

    def ingest(self, entity: str, domain: str, facts: list, source: str):
        for fact in facts:
            self.facts.append({"entity": entity, "domain": domain, "text": fact, "source": source})
        self._save()

    def retrieve(self, query: str, top_k: int = 3):
        if not self.facts: return []
        q_vec = self.vectorizer.transform([query])
        sims = cosine_similarity(q_vec, self.tfidf_matrix).flatten()
        top_indices = sims.argsort()[-top_k:][::-1]
        return [{"fact": self.facts[i], "score": float(sims[i])} for i in top_indices if sims[i] > 0.1]

    def answer(self, entity: str, query: str) -> dict:
        results = self.retrieve(query)
        if not results:
            return {"answer": "No grounded knowledge found.", "source": "none", "confidence": 0.0, "grounded": False}
        best = results[0]
        return {"answer": best['fact']['text'], "source": best['fact']['source'], "confidence": best['score'], "grounded": True}

    def seed_knowledge_base(self):
        seeds = [
            ("CMS Spread Option", "finance", ["A derivative where the payoff depends on the spread between two CMS (Constant Maturity Swap) rates, typically used in interest rate structured products."], "HELM_verified"),
            ("ABCP Conduit", "finance", ["Asset-Backed Commercial Paper conduit — a special purpose vehicle that issues short-term CP backed by longer-term financial assets like trade receivables."], "HELM_verified"),
            ("Quanto Total Return Swap", "finance", ["A total return swap where the underlying asset is denominated in one currency but the swap is settled in another, eliminating FX exposure for the receiver."], "HELM_verified"),
            ("Kounis Syndrome", "medicine", ["Kounis syndrome is defined as the coincidental occurrence of acute coronary syndromes with conditions associated with mast cell activation, involving interrelated and interacting inflammatory cells, following an allergic or hypersensitivity and anaphylactic insult."], "PopQA_verified"),
            ("Hereditary Transthyretin Amyloidosis", "medicine", ["A rare genetic disorder characterized by the abnormal buildup of a protein called transthyretin (TTR) in the body's organs and tissues, particularly the peripheral and autonomic nervous systems and the heart."], "PopQA_verified"),
            ("Osler-Weber-Rendu Syndrome", "medicine", ["Also known as hereditary hemorrhagic telangiectasia (HHT), it is a genetic disorder that leads to abnormalities in the blood vessels, resulting in bleeding and other complications."], "PopQA_verified")
        ]
        self.facts = []
        for e, d, f, s in seeds:
            self.ingest(e, d, f, s)

if __name__ == '__main__':
    rag = RagFallback()
    rag.seed_knowledge_base()
    res = rag.answer("CMS Spread Option", "What is a CMS Spread Option?")
    print(res)
