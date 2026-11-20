# Step 10: a byte-level BPE tokenizer from scratch, with a round-trip check.
from minbpe import Tokenizer
text = open('data/input.txt').read()
train_text, held = text[:300_000], text[300_000:360_000]
print(f"'héllo 👋' in UTF-8: {list('héllo 👋'.encode('utf-8'))}  ({len('héllo 👋')} characters, {len('héllo 👋'.encode('utf-8'))} bytes)")

tok = Tokenizer()
tok.train(train_text, vocab_size=256 + 200)
print(f"learned {len(tok.merges)} merges; vocabulary {len(tok.vocab)}")
for (a, b), idx in list(tok.merges.items())[:6]:
    print(f"  merge {idx}: {tok.vocab[a]!r} + {tok.vocab[b]!r} -> {tok.vocab[idx]!r}")
for (a, b), idx in list(tok.merges.items())[-2:]:
    print(f"  merge {idx}: {tok.vocab[a]!r} + {tok.vocab[b]!r} -> {tok.vocab[idx]!r}")

ids = tok.encode(held)
print(f"\nheld-out text: {len(held.encode('utf-8')):,} bytes -> {len(ids):,} tokens, compression {len(held.encode('utf-8')) / len(ids):.2f}x")
for s in ["hello world", "héllo 👋 안녕", "the king the kingdom", "    indented    code", ""]:
    e = tok.encode(s)
    assert tok.decode(e) == s, s
    print(f"decode(encode({s!r})) == text: True   {len(e)} tokens {e if len(e) <= 14 else str(e[:14]) + '...'}")
assert tok.decode(tok.encode(held)) == held
print(f"round trip on all {len(held):,} held-out characters: True")

print("\nwhy tokenization causes surprises:")
for s in ["king", " king", "king ", "kings", "12345", "1234567", "12 345"]:
    e = tok.encode(s)
    print(f"  {s!r:11s} -> {[tok.vocab[i].decode('utf-8', errors='replace') for i in e]}")
