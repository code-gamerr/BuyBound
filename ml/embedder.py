"""Pretrained embedders for AI buyer ↔ product matching.

Default (plan): hyp1231/blair-roberta-base
Fallback: sentence-transformers/all-MiniLM-L6-v2 via MODEL_ID env.
"""

from __future__ import annotations

import os
from typing import List

import numpy as np
import torch
from transformers import AutoModel, AutoTokenizer

DEFAULT_MODEL = os.getenv("MODEL_ID", "hyp1231/blair-roberta-base")

_embedder: "PretrainedEmbedder | None" = None


def _mean_pool(last_hidden: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
    mask = attention_mask.unsqueeze(-1).expand(last_hidden.size()).float()
    summed = torch.sum(last_hidden * mask, dim=1)
    counts = torch.clamp(mask.sum(dim=1), min=1e-9)
    return summed / counts


class PretrainedEmbedder:
    def __init__(self, model_id: str | None = None):
        self.model_id = model_id or DEFAULT_MODEL
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"Loading pretrained model {self.model_id} on {self.device}...")
        self.tokenizer = AutoTokenizer.from_pretrained(self.model_id)
        self.model = AutoModel.from_pretrained(self.model_id)
        self.model.to(self.device)
        self.model.eval()
        # BLaIR / RoBERTa-style: CLS; MiniLM: mean pool
        self.use_cls = "blair" in self.model_id.lower() or "roberta" in self.model_id.lower()

    @torch.inference_mode()
    def embed(self, texts: List[str], batch_size: int = 8) -> np.ndarray:
        vectors: list[np.ndarray] = []
        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            inputs = self.tokenizer(
                batch,
                padding=True,
                truncation=True,
                max_length=256,
                return_tensors="pt",
            ).to(self.device)
            out = self.model(**inputs, return_dict=True)
            if self.use_cls:
                emb = out.last_hidden_state[:, 0]
            else:
                emb = _mean_pool(out.last_hidden_state, inputs["attention_mask"])
            emb = torch.nn.functional.normalize(emb, p=2, dim=1)
            vectors.append(emb.cpu().numpy())
        if not vectors:
            # BLaIR base is 768-d; MiniLM 384-d — unknown until first embed
            return np.zeros((0, 768), dtype=np.float32)
        return np.vstack(vectors)

    def info(self) -> dict:
        return {
            "model_id": self.model_id,
            "device": self.device,
            "pooling": "cls" if self.use_cls else "mean",
            "phase": "pretrained_retrieval",
        }


def get_embedder(force_reload: bool = False) -> PretrainedEmbedder:
    global _embedder
    model_id = os.getenv("MODEL_ID", DEFAULT_MODEL)
    if force_reload or _embedder is None or _embedder.model_id != model_id:
        _embedder = PretrainedEmbedder(model_id)
    return _embedder
