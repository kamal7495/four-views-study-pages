# Step 1: a scalar autograd engine. Predict every gradient by hand before you run this.
import torch
from micrograd import Value

a, b, c, f = Value(2.0), Value(-3.0), Value(10.0), Value(-2.0)
L = (a * b + c) * f                         # L = (a*b + c) * f
n = L.backward()
print(f"L = {L.data}   nodes in the graph: {n}")
print(f"dL/da = {a.grad}  (hand: b*f = {-3.0 * -2.0})")
print(f"dL/db = {b.grad}  (hand: a*f = {2.0 * -2.0})")
print(f"dL/dc = {c.grad}  (hand: f   = {-2.0})")
print(f"dL/df = {f.grad}  (hand: a*b + c = {2.0 * -3.0 + 10.0})")

# a node used twice: y = x*x + x, so dy/dx = 2x + 1 = 7 at x = 3
x = Value(3.0)
y = x * x + x
y.backward()
print(f"\nreused node: y = {y.data}, dy/dx = {x.grad}  (calculus says 2*3 + 1 = 7)")

# the same neuron in PyTorch
w1, w2, b0 = [torch.tensor(v, dtype=torch.double, requires_grad=True) for v in (-3.0, 1.0, 6.8813735870195432)]
x1, x2 = torch.tensor(2.0, dtype=torch.double), torch.tensor(0.0, dtype=torch.double)
o = torch.tanh(x1 * w1 + x2 * w2 + b0)
o.backward()
W1, W2, B = Value(-3.0), Value(1.0), Value(6.8813735870195432)
out = (Value(2.0) * W1 + Value(0.0) * W2 + B).tanh()
out.backward()
print(f"\ntanh neuron  output {out.data:.6f} (torch {o.item():.6f})")
print(f"w1.grad  ours {W1.grad:.6f}   torch {w1.grad.item():.6f}")
print(f"w2.grad  ours {W2.grad:.6f}   torch {w2.grad.item():.6f}")
print(f"b.grad   ours {B.grad:.6f}   torch {b0.grad.item():.6f}")
