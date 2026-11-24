import math
import numpy as np
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return c - h, c + h
def cosine(a, b): return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))
def softmax(z, axis=-1): z = z - z.max(axis=axis, keepdims=True); e = np.exp(z); return e / e.sum(axis=axis, keepdims=True)
def entropy(p): p = p[p > 0]; return float(-(p * np.log(p)).sum())
