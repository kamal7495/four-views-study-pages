def cpu(n=3_000_000):
    x = 0
    for i in range(n): x += i * i
    return x
