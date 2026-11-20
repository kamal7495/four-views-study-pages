# Step 2: train a 2-layer MLP on two moons with the scalar engine, zeroing gradients by hand.
import random, numpy as np
from micrograd import Value, MLP

random.seed(1337); np.random.seed(1337)
n = 100                                      # 50 points per moon, with noise
t = np.linspace(0, np.pi, n // 2)
X = np.vstack([np.c_[np.cos(t), np.sin(t)], np.c_[1 - np.cos(t), 0.5 - np.sin(t)]]) + np.random.normal(0, 0.1, (n, 2))
y = np.array([1] * (n // 2) + [-1] * (n // 2))
model = MLP(2, [8, 8, 1])
print(f"X {X.shape}  y {y.shape}  parameters {len(model.parameters())}")

def loss_fn(zero):
    scores = [model(list(map(Value, xi))) for xi in X]
    data_loss = sum((1 + -yi * s).relu() for yi, s in zip(y, scores)) * (1.0 / n)   # hinge loss
    reg = 1e-4 * sum((p * p for p in model.parameters()), Value(0.0))
    total = data_loss + reg
    acc = sum((yi > 0) == (s.data > 0) for yi, s in zip(y, scores)) / n
    if zero:
        for p in model.parameters():
            p.grad = 0.0                     # forget this line and every step adds to the last one
    total.backward()
    return total, acc

for k in range(60):
    total, acc = loss_fn(zero=True)
    lr = 0.1 - 0.09 * k / 60
    for p in model.parameters():
        p.data -= lr * p.grad
    if k % 10 == 0 or k == 59:
        print(f"step {k:3d}  loss {total.data:.4f}  accuracy {acc * 100:5.1f}%  lr {lr:.3f}")
