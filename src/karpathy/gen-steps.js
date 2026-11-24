// Builds data-2-steps.js from the lab code and its recorded output (src/labs/karpathy).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'karpathy');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const mg = rd('micrograd.py'), gpt = rd('gpt.py'), bpe = rd('minbpe.py');
const steps = [
 { title: 'Build a scalar autograd engine and its topological backward pass',
   what: 'Implement a Value class from scratch: each operation creates a node that remembers its children and a _backward closure; backward() sorts the graph topologically and applies the chain rule in reverse. This is the micrograd idea (Karpathy\'s "The spelled-out intro to neural networks and backpropagation"); the code here is written for this lab. The project is in [[src/labs/karpathy]]: Python 3.12, PyTorch and numpy, run on CPU. Before you run it, predict the four gradients by hand.',
   files: [f('micrograd.py (Value)', cut(mg, 'class Value:', 'class Neuron:')), cmdf('micrograd')],
   hood: 'The expression has 7 nodes (four leaves, the product, the sum and the final product). dL/da is b*f = 6 and dL/df is a*b + c = 4, which the engine reproduced. The reused-node test is the important one: y = x*x + x at x = 3 has dy/dx = 2x + 1 = 7. Each node pushes its contribution with += because x feeds both the product and the sum; with = the second write would erase the first (debug case 2 shows the wrong answer, 3.0). The tanh neuron matched PyTorch to six decimals: o = tanh(x1*w1 + x2*w2 + b) is 0.707107 with w1.grad 1.0 and b.grad 0.5.',
   run: { cmd: run('micrograd') } },
 { title: 'Train a 2-layer MLP on two moons with a manual zero-grad',
   what: 'Build Neuron, Layer-like MLP classes on top of Value, generate two noisy half-moons with numpy, and train with a hinge loss and plain gradient descent. Zero each parameter\'s gradient yourself before backward(). Predict the parameter count of MLP(2, [8, 8, 1]) and the loss and accuracy of the untrained network.',
   files: [f('micrograd.py (Neuron and MLP)', cut(mg, 'class Neuron:', undefined)), cmdf('mlp')],
   hood: 'The network has 2*8 + 8 + 8*8 + 8 + 8*1 + 1 = 105 parameters. A scorer near zero would give a hinge loss near 1; this random start gave 1.88 and 22% accuracy, then 88% within 10 steps, and the loss crept down to 0.2957 while accuracy stayed at 88% (the two moons overlap because of the noise). The p.grad = 0.0 line is not decoration: without it each step adds its gradient to the previous one, so the effective step grows and the loss oscillates instead of falling (debug case 1: after 25 steps 0.533 against 0.302).',
   run: { cmd: run('mlp') } },
 { title: 'Build a bigram language model: counts, NLL and torch.multinomial',
   what: 'Read 32,033 names, build the 27x27 count table, normalise it with broadcasting, compute the average negative log-likelihood, sample new names with torch.multinomial, then reproduce the same model as one linear layer on one-hot inputs trained by gradient descent. Predict the loss of a uniform guess and the shapes of N, the one-hot matrix and W.',
   files: [cmdf('bigram')],
   hood: 'A uniform guess over 27 symbols costs -ln(1/27) = 3.2958 nats. The counting model reached 2.4544 over 228,146 bigrams, with +1 smoothing so that no bigram has probability zero. P /= P.sum(1, keepdim=True) divides a (27, 27) tensor by a (27, 1) column: the singleton dimension broadcasts across columns, and getting it wrong (dividing by P.sum(0)) normalises columns instead, with no error. The network starts at 3.92 with random weights and reaches 2.4928 after 100 steps: gradient descent rediscovers the counts. Samples such as "momasurailezitynn" look name-like but have no memory beyond one character.',
   run: { cmd: run('bigram') } },
 { title: 'Implement the Bengio et al. (2003) character MLP',
   what: 'Build the train, dev and test splits with a 3-character context, an embedding table C, a hidden tanh layer and an output layer, and train with F.cross_entropy on mini-batches. Predict the shape of Xtr, of C[X] for a batch of 32, and of its view, and count the parameters.',
   files: [cmdf('bengio')],
   hood: 'Xtr is (182625, 3): every 3-character context in 80% of the names. C[Xtr[ix]] indexes a (27, 10) table with a (32, 3) integer tensor and returns (32, 3, 10); view(32, 30) concatenates the three embeddings without copying. The model has 27*10 + 30*200 + 200 + 200*27 + 27 = 11,897 parameters. The loss starts at 3.30, close to -ln(1/27), because W2 was scaled by 0.01; the printed mini-batch losses jump around (2.02, 1.89, 2.19, 1.93) because each batch is only 32 examples, so judge by the full-split numbers: train 2.1519 and dev 2.1725, against 2.45 for the bigram. A dev loss close to the train loss means this small model is under-fitting, not over-fitting.',
   run: { cmd: run('bengio') } },
 { title: 'Diagnose saturated tanh and fix it with Kaiming initialisation and BatchNorm',
   what: 'Measure the initial loss and the fraction of saturated tanh activations under three initialisations, then write BatchNorm1d by hand with running buffers and see how it behaves in training and evaluation mode. Predict the initial loss when W2 ~ N(0, 1) and the fraction with |h| > 0.99 for W1 ~ N(0, 1).',
   files: [cmdf('init')],
   hood: 'With W2 ~ N(0, 1) the first loss was 33.08, ten times the uniform 3.30, because the logits had a large spread and the model was confidently wrong; scaling W2 by 0.01 gave 3.34. Unscaled W1 saturated 61.6% of the hidden units (|h| > 0.99); Kaiming scaling (5/3)/sqrt(30) cut that to 9.9%, and the mean tanh gradient factor 1 - h^2 rose from 0.149 to 0.431. No unit was saturated for all 2,000 examples, so none was fully dead here, but a unit that is stays dead because its gradient is exactly zero. The hand-written BatchNorm\'s running mean converged to 4.825 and variance to 9.18 for data from N(5, 3^2) (momentum 0.1, 200 batches); in eval mode it normalises with those stored values, so the output does not depend on the batch.',
   run: { cmd: run('init') } },
 { title: 'Derive the gradients by hand and check them with max_diff',
   what: 'Run a forward pass that keeps every intermediate (Linear, BatchNorm written as primitive steps, tanh, Linear, cross-entropy), then derive each gradient yourself with no .backward() and compare against autograd. Add a finite-difference check on one weight. Predict the formula and shape of dlogits and the size of the largest difference in float64.',
   files: [cmdf('backprop')],
   hood: 'dlogits is softmax(logits) with 1 subtracted at the correct class, divided by the batch size 32: shape (32, 27). Every manual gradient matched autograd within 4.2e-17 (float64); torch.all(a == b) printed False for each because exact equality is too strict for floating point, which is why the comparison reports allclose and the maximum absolute difference. The finite difference on W1[3, 5] with eps = 1e-6 gave -0.00569688, the same eight digits as the analytical gradient and as autograd. Broadcasting shows up backwards: the bias b2 was added to every row in the forward pass, so its gradient is dlogits.sum(0). BatchNorm\'s backward is one expression with a (n - 1) correction because the variance used Bessel\'s correction.',
   run: { cmd: run('backprop') } },
 { title: 'Refactor into a hierarchical WaveNet-style model',
   what: 'Group consecutive characters with a FlattenConsecutive layer, stack three levels, and write BatchNorm for three-dimensional input. Then try the stock nn.BatchNorm1d on a (B, T, C) tensor. Predict the shape after each layer for a batch of 4, and the parameter count.',
   files: [cmdf('wavenet')],
   hood: 'Shapes: (4, 8) -> Embedding (4, 8, 10) -> FlattenConsecutive (4, 4, 20) -> Linear (4, 4, 68) -> ... -> (4, 2, 136) -> (4, 2, 68) -> (4, 136) -> (4, 68) -> logits (4, 27). The model has 22,397 parameters and reached train 2.1228 and dev 2.1380, slightly better than the flat MLP (2.17) with fewer parameters. The BatchNorm trap is printed at the end: nn.BatchNorm1d(68) on (32, 4, 68) fails with "running_mean should contain 4 elements not 68", because it reads dimension 1 as the channels. Reducing over dims (0, 1) gives 68 statistics; reducing over dim 0 only gives 4 x 68 = 272, one per time step, which silently changes what is normalised.',
   run: { cmd: run('wavenet') } },
 { title: 'Implement single-head and multi-head causal self-attention',
   what: 'Project x to keys, queries and values, compute scaled scores, apply a lower-triangular mask with masked_fill(-inf), softmax, and weight the values. Check causality by changing future tokens, then concatenate four heads. Predict the shapes and the variance of q @ k^T for head size 16, with and without scaling.',
   files: [cmdf('attention'), f('gpt.py (Head)', cut(gpt, 'class Head(nn.Module):', 'class MultiHead'))],
   hood: 'k, q and v are (4, 8, 16) and the scores are (4, 8, 8). For unit-variance q and k of size 16 the unscaled scores had variance 17.5 and the scaled ones 1.09; softmax of the unscaled scores put on average 0.786 of the weight on the largest entry, the scaled ones 0.375. Row 3 of the masked weights is [0.323, 0.218, 0.244, 0.215, 0, 0, 0, 0] and sums to 1. Replacing tokens 5 to 7 changed outputs 0 to 4 by exactly 0.0 and positions 5 onward by 0.42, which is the causality test to keep. Four heads of size 8 concatenate back to (4, 8, 32); the whole attention block has 4,128 parameters, the same as one head of size 32, so extra heads cost nothing but change what the model can attend to.',
   run: { cmd: run('attention') } },
 { title: 'Assemble the full GPT and train it on TinyShakespeare',
   what: 'Combine token and position embeddings, pre-norm transformer blocks, a final LayerNorm and a linear head, and train a 4-layer, 4-head model on the 1.1 MB TinyShakespeare text with AdamW, warm-up, cosine decay and gradient clipping, tracking train and validation loss. Predict the initial loss, the parameter count, and the KV-cache size of one 64-token sequence in fp32.',
   files: [f('gpt.py (blocks and model)', cut(gpt, 'class MultiHead', undefined)), cmdf('gpt')],
   hood: 'Initial loss was 4.1721 against -ln(1/65) = 4.1744, as it should be with 0.02-std initialisation. The model has 211,777 parameters. Training took 26 s on CPU: validation loss fell 4.17 -> 2.34 -> 1.99 -> 1.92 -> 1.88 -> 1.84, with training loss ending at 1.67; the growing gap (0.17) is mild over-fitting on a 1 MB text. The samples have the shapes of the play (speaker names in capitals, line breaks) but are not meaningful: 1,500 steps of a 0.2M-parameter model. The per-sequence KV cache would be 2 x 4 layers x 64 channels x 64 tokens x 4 bytes = 131,072 bytes, which is why serving cost scales with context length and batch size, not just parameters.',
   run: { cmd: run('gpt') } },
 { title: 'Implement a UTF-8 BPE tokenizer and verify the round trip',
   what: 'Train byte-level BPE with a GPT-2-style splitting regex on part of TinyShakespeare, then encode, decode and test decode(encode(text)) == text on awkward strings. Predict the UTF-8 byte length of "héllo 👋" and what the round trip must return.',
   files: [f('minbpe.py', bpe), cmdf('bpe')],
   hood: '"héllo 👋" is 7 characters and 11 bytes (é is 2 bytes, the emoji 4). Starting from the 256 byte values, 200 merges were learned from 300,000 characters; the first ones are space-letter pairs such as " t", "he", "ou", because the splitting pattern keeps a leading space attached to the following word. Held-out text of 60,000 bytes became 32,877 tokens (1.82x compression), and every round trip held, including emoji and Hangul, since the base alphabet is bytes. Tokenization shows its edges in the last lines: "king" and " king" are different token sequences (a leading space is part of the token), a trailing space is its own token, and the digits of 1234567 are 7 separate tokens here, while a real vocabulary would chunk numbers arbitrarily, which is one reason arithmetic is hard for language models.',
   run: { cmd: run('bpe') } },
 { title: 'Give attention a sense of order, regularise with dropout and schedule the learning rate',
   what: 'Shuffle the tokens of a self-attention layer with and without sinusoidal position encodings, measure how position similarity falls with distance, train a wide MLP on 20 noisy points with and without dropout over five seeds, and print a warm-up plus cosine learning-rate schedule. Predict whether attention alone notices a shuffle and whether dropout lowers held-out loss.',
   files: [cmdf('position')],
   hood: 'Shuffling the tokens changed the outputs only by float error (1.19e-07: the outputs just shuffle with the tokens), so attention alone has no sense of order; adding position encodings to the slots gave a difference of 0.421 for the same shuffle. The cosine between position 0 and position d fell from 1.0 to 0.957, 0.858, 0.729, 0.658 and 0.495 at d = 1, 2, 4, 8 and 16 (and rose to 0.602 at d = 32, because sinusoids are periodic). Over five seeds the 20-point MLP reached train loss 0.003 and held-out loss 0.189 without dropout, and 0.033 and 0.156 with dropout 0.3 (the noise floor is 0.09); in train mode two forward passes differ and in eval mode they match. The schedule rose linearly to 6e-4 at step 99, then decayed by a cosine to 6e-5 at the end.',
   run: { cmd: run('position') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
