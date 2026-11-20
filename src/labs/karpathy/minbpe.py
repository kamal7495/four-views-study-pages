"""A byte-level BPE tokenizer in the spirit of Karpathy's minbpe, written for this lab."""
import regex as re
from collections import Counter

GPT2_PATTERN = r"""'(?:[sdmt]|ll|ve|re)| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+"""


def get_stats(ids, counts=None, weight=1):
    counts = {} if counts is None else counts
    for pair in zip(ids, ids[1:]):
        counts[pair] = counts.get(pair, 0) + weight
    return counts


def merge(ids, pair, idx):
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and ids[i] == pair[0] and ids[i + 1] == pair[1]:
            out.append(idx); i += 2
        else:
            out.append(ids[i]); i += 1
    return out


class Tokenizer:
    def __init__(self, pattern=GPT2_PATTERN):
        self.pattern = re.compile(pattern) if pattern else None
        self.merges = {}                                        # (int, int) -> new token id
        self.vocab = {i: bytes([i]) for i in range(256)}        # token id -> bytes

    def _chunks(self, text):
        return self.pattern.findall(text) if self.pattern else [text]

    def train(self, text, vocab_size):
        counts = Counter(self._chunks(text))                    # identical chunks are merged once, with a weight
        words = {c: list(c.encode('utf-8')) for c in counts}
        for idx in range(256, vocab_size):
            stats = {}
            for c, ids in words.items():
                get_stats(ids, stats, counts[c])
            if not stats:
                break
            pair = max(stats, key=stats.get)
            self.merges[pair] = idx
            self.vocab[idx] = self.vocab[pair[0]] + self.vocab[pair[1]]
            for c in words:
                words[c] = merge(words[c], pair, idx)

    def _encode_chunk(self, b):
        ids = list(b)
        while len(ids) >= 2:
            stats = get_stats(ids)
            pair = min(stats, key=lambda p: self.merges.get(p, float('inf')))   # earliest-learned merge first
            if pair not in self.merges:
                break
            ids = merge(ids, pair, self.merges[pair])
        return ids

    def encode(self, text):
        ids = []
        for c in self._chunks(text):
            ids.extend(self._encode_chunk(c.encode('utf-8')))
        return ids

    def decode(self, ids):
        return b''.join(self.vocab[i] for i in ids).decode('utf-8', errors='replace')
