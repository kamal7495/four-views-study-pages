/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'pipeline',short:'Pipeline',title:`The LLM training pipeline: pre-training, SFT, post-training`,
 body:[
  `A chat model is built in stages. Pre-training trains a network to predict the next token over a huge slice of internet text; the result, a base model, is a lossy compression of that text and an internet-document simulator: ask it a question and it continues the document, which may be another question. Supervised fine-tuning (SFT) then continues training on a much smaller set of conversations, written by labelers and by other models, so that the same network imitates an assistant persona. Post-training with reinforcement learning (next concept) goes beyond imitation.`,
  `Each stage changes the data and the loss target, not the architecture: all three minimise a next-token objective or a reward on the same transformer. Almost all knowledge comes from pre-training (billions of dollars of compute at the top end); SFT mostly teaches format and style; the conversation is flattened into one token stream with special tokens marking who is speaking. That is why the base model's answers feel like vague recollections of the internet, and why a prompt looks like a chat template to the network, not a form.`],
 analogy:`Pre-training is reading a library, SFT is an apprenticeship with worked examples, and post-training is practice with a scoreboard. The library supplies knowledge, the apprenticeship the manners, the practice the problem-solving habits.`,
 codes:[
  {file:'Instead of: treating a base model as an assistant',lang:'py',code:`prompt = "What is the capital of France?"
text = base_model.generate(prompt)
# often continues with more quiz questions: it is simulating a web page, not answering`},
  {file:'Try: render the conversation the way SFT data was rendered',lang:'py',code:`messages = [{"role": "user", "content": "What is the capital of France?"}]
tokens = tokenizer.apply_chat_template(messages, add_generation_prompt=True)
# <|user|> ... <|end|> <|assistant|>   the model now continues as the assistant`}],
 say:`Base models simulate documents, SFT teaches the assistant persona on top, and the knowledge is still the pre-training; I check which stage a behaviour came from before I try to fix it.`},

{id:'rl',short:'RLHF, RLVR',title:`Post-training: RLHF, verifiable rewards and reasoning models`,
 body:[
  `Reinforcement learning from human feedback (RLHF) trains a reward model on human rankings of answers, then optimises the language model to score well under it. It works where no ground truth exists (jokes, summaries) but the reward model is a gameable proxy, so training stops after a modest number of steps before the policy learns to fool it. Reinforcement learning with verifiable rewards (RLVR) scores answers with a checker instead: a maths answer matches or it does not, a unit test passes or it fails. A checker cannot be gamed in the same way, so the model can be trained for much longer.`,
  `Run on problems with checkable answers, RLVR changes how the model behaves: it learns to write long chains of thought, check its own work and try alternatives, which is why reasoning models spend many tokens before answering. The reward is sampled from the model's own attempts, so the policy gradient raises the probability of the sequences that succeeded and lowers the rest. The lesson for an engineer: more thinking tokens are extra computation per answer, and a verifier is worth more than a bigger labelled set whenever one exists.`],
 analogy:`RLHF is a taste-tester who can be flattered; RLVR is a compiler with a test suite. You can train against the test suite all night, but only against the taster for a while.`,
 codes:[
  {file:'Instead of: optimising against a learned proxy for too long',lang:'py',code:`for step in range(100_000):
    reward = reward_model(prompt, sample)      # a neural net: it can be exploited
    policy.update(sample, reward)              # the policy drifts toward what fools it`},
  {file:'Try: a verifiable reward where the task allows it',lang:'py',code:`def reward(sample, test_cases):
    return 1.0 if all(run(sample, t.input) == t.expected for t in test_cases) else 0.0
# success is checked, not judged; sample several attempts and reinforce the ones that pass`}],
 say:`RLHF optimises a learned proxy and must stop early; RLVR optimises a checker, which is how reasoning models learn to think at length.`},

{id:'bpe',short:'Tokenization',title:`Tokenization and byte-pair encoding`,
 body:[
  `A language model reads integer token ids, not characters. Byte-pair encoding starts from the 256 bytes of UTF-8 and repeatedly merges the most frequent adjacent pair into a new token, recording the merge. Encoding replays the merges in the order they were learned; decoding concatenates each token's bytes and decodes them as UTF-8. Production tokenizers first split the text with a regular expression (letters, digits, punctuation and whitespace chunks) so that merges cannot cross those categories. A larger vocabulary shortens sequences (cheaper attention) but makes the embedding table and the output layer bigger and rare tokens poorly trained.`,
  `Many famous failures come from here, not from the network. A model cannot reliably count the letters of a word or reverse it because a token is an opaque id covering several letters; arithmetic suffers because numbers split into arbitrary chunks; and a token with a leading space differs from one without, so a prompt ending in a space changes the distribution. In the lab, 200 merges trained on Shakespeare compressed held-out text from 60,000 bytes to 32,877 tokens (1.82x), and decode(encode(text)) == text held for every string tested, including emoji and Korean, because the base alphabet is raw bytes.`],
 analogy:`Like a custom compression dictionary shipped with a file format: the model only ever sees dictionary indexes, so anything the dictionary glues together cannot be inspected letter by letter.`,
 codes:[
  {file:'Instead of: assuming the model sees characters',lang:'py',code:`prompt = "How many r's are in strawberry?"
# the model receives a few opaque ids, e.g. [str, aw, berry]: no letter is visible to it`},
  {file:'Try: look at the tokens, and give the model characters when you need them',lang:'py',code:`ids = tok.encode("strawberry")           # a handful of ids, not 10 letters
spelled = " ".join("strawberry")         # "s t r a w b e r r y": one token per letter
assert tok.decode(tok.encode(text)) == text      # always test the round trip`}],
 say:`Tokenization is a lossless but opaque compression; spelling, counting and arithmetic bugs usually trace back to how a string was split, not to the model.`},

{id:'autograd',short:'Autograd',title:`Scalar autograd and the computational graph (micrograd)`,
 body:[
  `Every arithmetic operation builds a node that remembers its inputs and how to push a gradient back to them. Calling backward on the output sorts the graph topologically (children before parents), sets the output's gradient to 1 and walks the order in reverse, each node applying the chain rule to its children. The local derivative of a sum is 1 for each input, of a product the other input, of tanh it is 1 - tanh(x)^2.`,
  `The one detail that bites is accumulation: a node used in two places receives two gradient contributions, so each _backward must use += and the gradient must be zeroed before the next backward pass. In the lab, y = x*x + x at x = 3 gave dy/dx = 7 (2x + 1), and a version that used = gave 3. The same engine trained a 105-parameter MLP on two moons to 88% accuracy in 60 steps. PyTorch does the same thing on tensors instead of scalars.`],
 analogy:`Like recording a transaction log while the program runs, then replaying it backwards to settle who owes whom: a party involved in two transactions gets two entries added together.`,
 codes:[
  {file:'Instead of: overwriting the gradient',lang:'py',code:`def _backward():
    self.grad = other.data * out.grad     # a node used twice keeps only the last contribution
    other.grad = self.data * out.grad`},
  {file:'Try: accumulate, and zero before each backward pass',lang:'py',code:`def _backward():
    self.grad += other.data * out.grad
    other.grad += self.data * out.grad
for p in params: p.grad = 0.0             # then loss.backward()`}],
 say:`Backpropagation is the chain rule over a topologically sorted graph, with += because a node can feed several consumers.`},

{id:'lm',short:'Bigram, MLP',title:`Bigram and MLP language models: NLL, embeddings, initial loss`,
 body:[
  `A bigram model predicts the next character from only the current one, either by counting into a 27x27 table or by a single linear layer on a one-hot input; both are trained to minimise the negative log-likelihood of the data. The lab's counting model reached an average NLL of 2.4544 over 228,146 bigrams, and the network, trained by gradient descent, approached the same value (2.49 after 100 steps) because it is the same model. Sampling uses torch.multinomial on each row of probabilities. The Bengio et al. (2003) model feeds the last few characters through a shared embedding table, concatenates them, and adds a hidden layer: C[X] indexes the table with an integer tensor, view flattens, F.cross_entropy fuses softmax and NLL.`,
  `A free sanity check comes before training: with a vocabulary of 27, an untrained model should predict roughly uniformly, so its loss should be -ln(1/27) = 3.2958. A loss of 15 or 33 at step 0 means the logits are far too large, and the first thousands of steps are wasted just squashing them. The embedding of 10 dimensions over 27 characters plus a 200-unit hidden layer had 11,897 parameters and reached a dev loss of 2.1725 in the lab, against 2.45 for the bigram.`],
 analogy:`An embedding table is a lookup into a dictionary of learned feature vectors, like a foreign-key join where the joined row is also trained.`,
 codes:[
  {file:'Instead of: starting with arbitrary output weights',lang:'py',code:`W2 = torch.randn(200, 27)           # logits with std 9
loss = F.cross_entropy(h @ W2, Y)   # about 15 at step 0 instead of 3.30`},
  {file:'Try: check the initial loss against -ln(1/V) and scale the last layer down',lang:'py',code:`print(-math.log(1 / 27))             # 3.2958
W2 = torch.randn(200, 27) * 0.01    # logits near zero: loss about 3.31
emb = C[X]                          # (B, 3, 10): index with a (B, 3) tensor
logits = torch.tanh(emb.view(B, -1) @ W1 + b1) @ W2 + b2`}],
 say:`I know the loss an untrained model should print, -ln(1/vocab), and treat any big gap at step 0 as an initialisation bug.`},

{id:'init',short:'Init, BatchNorm',title:`Activations, initialisation and BatchNorm`,
 body:[
  `A deep network trains only if signals neither vanish nor explode as they pass through the layers. Kaiming initialisation draws weights with standard deviation gain / sqrt(fan_in) (the gain is 5/3 for tanh, sqrt(2) for ReLU), which keeps each layer's output variance about equal to its input's. With unscaled weights the tanh pre-activations had a standard deviation of 5.42 and 62% of activations were saturated beyond 0.99, where the local gradient 1 - h^2 is nearly zero (a mean gradient factor of 0.149, against 0.431 with Kaiming scaling). A neuron saturated for every example gets no gradient at all and never recovers.`,
  `BatchNorm standardises each channel by the batch mean and variance and then rescales with learned gain and bias, which makes training much less sensitive to initialisation. It behaves differently in training and evaluation: training uses the current batch's statistics, and updates running estimates with momentum; evaluation uses only the running estimates. Forgetting to switch modes makes a prediction depend on the other examples in the batch (and a batch of one raises an error). LayerNorm and RMSNorm normalise across the features of each example instead, so they need no running buffers and work for any batch size, which is why transformers use them.`],
 analogy:`BatchNorm is a service that calibrates against the day's traffic during load testing but must use stored baselines in production; running with the wrong switch changes behaviour.`,
 codes:[
  {file:'Instead of: standard-normal weights through a tanh',lang:'py',code:`W1 = torch.randn(30, 200)                 # pre-activation std about 5.4
h = torch.tanh(x @ W1)                    # 62% of units beyond |0.99|: gradients vanish`},
  {file:'Try: Kaiming scaling, and the right BatchNorm mode',lang:'py',code:`W1 = torch.randn(30, 200) * (5 / 3) / 30 ** 0.5     # gain / sqrt(fan_in)
model.train()   # batch statistics, updates running buffers
model.eval()    # running statistics only; do this before inference`}],
 say:`Initialisation keeps activations in the live range of the nonlinearity, BatchNorm hides the problem but has a train/eval split, and transformers use LayerNorm to avoid it.`},

{id:'manual',short:'Manual backprop',title:`Manual backpropagation: cross-entropy, Linear, BatchNorm`,
 body:[
  `Deriving gradients by hand through a whole network shows what autograd does. For softmax followed by cross-entropy the gradient of the loss with respect to the logits is simple: the softmax probabilities, minus 1 at the correct class, divided by the batch size. A linear layer y = xW + b gives dW = x^T dy, dx = dy W^T and db = dy.sum(0). Any operation that broadcast a tensor in the forward pass sums over the broadcast dimensions in the backward pass. tanh contributes the factor 1 - h^2, and BatchNorm has a closed form for all its paths through the mean and variance.`,
  `You verify each step against autograd, not by eyeballing the result: compare every manual gradient with the autograd one and report the maximum absolute difference. In the lab all ten tensors (logits, h, W2, b2, hpreact, bngain, bnbias, hprebn, W1, b1) agreed to within 4e-17 in double precision, and a finite-difference check on one weight, (f(w + e) - f(w - e)) / 2e, gave -0.00569688 against -0.00569688 from the analytical formula. Use float64 when you do this, or tiny rounding errors will look like bugs.`],
 analogy:`Like writing the inverse of a function and asserting f(g(x)) == x on random inputs: the check is mechanical and cheap, and it localises the bug to one layer.`,
 codes:[
  {file:'Instead of: trusting hand-derived gradients',lang:'py',code:`dlogits = F.softmax(logits, 1)
dlogits[range(n), Y] -= 1
dW2 = h.T @ dlogits                    # forgot the 1/n: the gradient is n times too big`},
  {file:'Try: derive, then compare with autograd and with finite differences',lang:'py',code:`dlogits /= n
cmp('logits', dlogits, logits)         # prints exact / allclose / maxdiff
num = (f(w + 1e-6) - f(w - 1e-6)) / 2e-6   # numerical check on one weight, in float64`}],
 say:`I derive gradients by hand to understand a layer, then prove them against autograd and a finite difference, never by looking at the numbers.`},

{id:'wavenet',short:'WaveNet',title:`Hierarchical models, shapes and the BatchNorm axis`,
 body:[
  `Squashing all the context into one hidden layer wastes capacity; a hierarchical model merges neighbours gradually, as in WaveNet. The lab groups pairs of characters three times, so an 8-character window becomes 4 pairs, then 2, then 1: shapes (B, 8, 10) -> (B, 4, 20) -> (B, 2, 136) -> (B, 136). The grouping is a view, which reshapes without copying when the memory layout allows; transpose and permute reorder axes instead and make a tensor non-contiguous. The result reached a dev loss of 2.138 with 22,397 parameters, against 2.17 for the flat three-character MLP.`,
  `The classic trap is BatchNorm over a three-dimensional tensor. nn.BatchNorm1d expects (B, C, T), with channels in the middle; fed the (B, T, C) layout produced above it either raises a size error (running_mean should contain 4 elements not 68) or, when the sizes happen to match, normalises the time axis as if it were channels. A hand-written version must reduce over (0, 1) so that it keeps one mean per channel, not one per time step. Always print shapes after each layer and assert the ones you expect.`],
 analogy:`Like a tournament bracket: neighbours play first, winners meet next, so the final sees the whole field after log2(8) = 3 rounds instead of one giant match.`,
 codes:[
  {file:'Instead of: BatchNorm1d on channels-last data',lang:'py',code:`x = torch.randn(32, 4, 68)             # (B, T, C)
nn.BatchNorm1d(68)(x)                  # RuntimeError: running_mean should contain 4 elements`},
  {file:'Try: reduce over batch and time, or move channels to dim 1',lang:'py',code:`mean = x.mean((0, 1), keepdim=True)    # (1, 1, C): one statistic per channel
y = nn.BatchNorm1d(68)(x.transpose(1, 2)).transpose(1, 2)   # (B, C, T) in, (B, T, C) out`}],
 say:`Hierarchy buys a wide receptive field cheaply, and every reshape is a chance to normalise the wrong axis, so I assert shapes at each stage.`},

{id:'attention',short:'Self-attention',title:`Self-attention and causal masking`,
 body:[
  `Each position produces a query ("what am I looking for"), a key ("what do I contain") and a value ("what I will give you"), all linear projections of the same input. The score between positions is q . k, the scores are scaled by 1 / sqrt(d_k), masked so position t sees only positions up to t, passed through a softmax so each row sums to 1, and used to take a weighted sum of the values. The mask is a lower-triangular matrix: masked_fill(tril == 0, -inf) before the softmax makes future positions get exactly zero weight. Multi-head attention runs several smaller heads in parallel (4 heads of size 8 here), concatenates them back to 32 channels and projects.`,
  `The scaling is about variance. If q and k have unit variance and size d_k, then q . k has variance d_k: in the lab 17.5 for d_k = 16 and about 255 for 256, against 1.0 after scaling. Large scores make the softmax nearly one-hot (the average maximum weight was 0.79 unscaled against 0.38 scaled) and its gradient p(1 - p) collapses, so the model learns slowly. The mask must come before the softmax: applied after, the weights stop summing to 1 (a row summed to 0.396) and information from future tokens leaks through the normalisation.`],
 analogy:`Each token runs a fuzzy lookup against all earlier tokens, like a SQL join on similarity with softmax weights instead of equality, restricted to the rows before it.`,
 codes:[
  {file:'Instead of: masking after the softmax, no scaling',lang:'py',code:`wei = q @ k.transpose(-2, -1)
wei = F.softmax(wei, dim=-1) * tril        # rows no longer sum to 1; future tokens leaked into the normaliser`},
  {file:'Try: scale, mask with -inf, then softmax',lang:'py',code:`wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5      # unit variance
wei = wei.masked_fill(tril[:T, :T] == 0, float('-inf'))
wei = F.softmax(wei, dim=-1)               # (B, T, T), rows sum to 1
out = wei @ v                              # (B, T, head_size)`}],
 say:`Attention is a masked, softmax-weighted lookup; I scale by 1/sqrt(d_k) to keep the softmax out of saturation and mask before the softmax.`},

{id:'block',short:'Transformer block',title:`The transformer block and training dynamics`,
 body:[
  `A block is self-attention followed by a position-wise feed-forward network (expand to 4 * n_embd, nonlinearity, project back), each wrapped in a residual connection: x = x + sa(ln(x)); x = x + ffwd(ln(x)). The residual path is a highway: gradients flow straight through the additions to early layers, which is what lets many layers train. Pre-norm (normalising the input of each sub-layer, as here) is more stable than post-norm. Token embeddings are added to learned position embeddings, because attention alone is permutation-invariant. The final LayerNorm and a linear head produce one logit vector per position.`,
  `The training recipe matters as much as the architecture. The lab's 211,777-parameter model (4 layers, 4 heads, n_embd 64, context 64) started at a loss of 4.1721, as expected for -ln(1/65) = 4.1744, and reached 1.67 train and 1.84 validation after 1,500 steps, with AdamW, a 100-step warm-up, cosine learning-rate decay from 3e-3 to 3e-4, and gradient-norm clipping at 1.0. A widening gap between train and validation loss is the signature of over-fitting; always evaluate on held-out data in eval mode with no_grad. Three more pieces complete the recipe (compare Dive into Deep Learning's chapters on attention, dropout and learning-rate scheduling). Self-attention is order-blind: shuffling the tokens only shuffled the outputs (difference 1.19e-07), so a model adds position information, for example sinusoidal encodings (a difference of 0.421 for the same shuffle once added) or the learned position embeddings the lab's GPT uses. Dropout randomly zeroes activations in training only, trading a higher training loss for a lower held-out one: over five seeds on 20 noisy points train loss went from 0.003 to 0.033 and held-out loss from 0.189 to 0.156, and the layer must be switched off with eval(). And the learning rate usually follows a schedule, a linear warm-up then a cosine decay, instead of a constant.`],
 analogy:`The residual stream is a shared bus every layer reads from and adds to, and the layers are services that write small deltas to it rather than replacing it.`,
 codes:[
  {file:'Instead of: a plain deep stack with no skip connections',lang:'py',code:`x = ffwd(sa(x))                  # gradients must pass through every layer's nonlinearity`},
  {file:'Try: pre-norm residual block and a safe optimiser loop',lang:'py',code:`x = x + self.sa(self.ln1(x))
x = x + self.ffwd(self.ln2(x))             # ffwd: n_embd -> 4*n_embd -> n_embd
opt.zero_grad(set_to_none=True); loss.backward()
torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step()`}],
 say:`Residual streams carry the signal, pre-norm keeps training stable, and warm-up, cosine decay and gradient clipping keep the optimiser from blowing up.`},

{id:'hardware',short:'Compute, memory',title:`Hardware, memory and inference economics`,
 body:[
  `Whether a workload is limited by arithmetic or by memory traffic decides its speed. Training and the prompt-processing phase of inference do large matrix multiplications with high arithmetic intensity (FLOPs per byte moved) and are compute-bound. Generating one token at a time is memory-bandwidth-bound: every weight and the whole KV cache must be read from memory to produce a single token. The KV cache stores each layer's keys and values for all previous tokens, so that attention need not recompute them; its size is 2 (K and V) x layers x kv-dimension x tokens x bytes per value. For the lab's model that is 2 x 4 x 64 x 64 x 4 bytes = 131,072 bytes per sequence in fp32; for an 8-billion-parameter model with 32 layers and 8 key-value heads of size 128, it is about 1.07 GB at 8,192 tokens in bf16.`,
  `Mixed precision (fp16 or bf16 for matrix multiplies, fp32 for accumulations and master weights) roughly halves memory and speeds up the hardware; bf16 keeps fp32's exponent range, so it avoids loss scaling. FlashAttention computes exact attention in tiles that stay in fast on-chip memory and fuses the softmax, so the T x T score matrix is never written to slow memory. That cuts memory traffic, not FLOPs, which is why it helps for long contexts. Batching many requests amortises the weight reads, which is why serving cost depends so strongly on batch size and context length.`],
 analogy:`Like a database query: a join that fits in cache is CPU-bound, but a scan over a huge table is limited by disk bandwidth no matter how fast the CPU is.`,
 codes:[
  {file:'Instead of: estimating speed from FLOPs alone',lang:'py',code:`tokens_per_s = gpu_flops / (2 * n_params)      # ignores that each token must stream all weights`},
  {file:'Try: compare the compute and the memory bound, and size the KV cache',lang:'py',code:`t_mem = (n_params * bytes_per_param + kv_cache_bytes) / mem_bandwidth     # per decoded token
t_cmp = 2 * n_params / gpu_flops
kv_bytes = 2 * n_layer * n_kv_heads * head_size * seq_len * bytes_per_value`}],
 say:`Decoding is memory-bound, so I size the KV cache and the weight reads first, and treat FlashAttention as a memory-traffic optimisation.`},

{id:'halluc',short:'Hallucination, context',title:`Hallucination, context windows and how to use an LLM`,
 body:[
  `A model's knowledge is stored in its weights as a vague, lossy recollection of the pre-training data, like something read a month ago. Asked about something it has seen rarely, it still produces the most plausible continuation, in the confident style of its training data, because sampling never says nothing: that is hallucination. The context window is the working memory: tokens in the context are directly attended to, so facts you paste in are far more reliable than facts the model has to recall. Mitigations are therefore to put the source in the context, to use tools such as search or a code interpreter, and to train the model to say it does not know.`,
  `The context window is finite and costs memory (the KV cache) and attention compute that grow with its length, and long contexts dilute attention. In practice: give the model the document and ask it to answer only from it; ask for several tokens of reasoning before a final answer on hard problems; let it call code for arithmetic and counting; start a new chat for a new topic, because earlier text is always in the context whether or not it helps; and verify anything that matters, since fluent text is not evidence.`],
 analogy:`The weights are long-term memory of something read long ago; the context window is the open document on your desk. You trust the desk far more than the recollection.`,
 codes:[
  {file:'Instead of: asking for a fact from memory',lang:'py',code:`answer = llm("What did section 4.2 of the 2019 policy say about excess?")   # recalled, may be invented`},
  {file:'Try: put the source in the context, require a quote, and use a tool for numbers',lang:'py',code:`prompt = f"Answer only from the text below. Quote the sentence you used.\\n\\n{document}\\n\\nQuestion: {q}"
answer = llm(prompt)
total = run_python("sum(x['amount'] for x in rows)")        # do arithmetic with code, not tokens`}],
 say:`Facts in the context beat facts in the weights, so I supply sources, require quotes, delegate arithmetic to code and verify what matters.`},

{id:'numerics',short:'Numerics',title:`Numerical stability: softmax, log-sum-exp and precision`,
 body:[
  `Floating-point numbers have a limited range. exp(1000) overflows to infinity in fp32, so a naive softmax of the logits [1000, 1001, 999] returned [nan, nan, nan]. Softmax is unchanged when you subtract the same constant from every logit, so implementations subtract the maximum first; then the largest exponent is 0 and nothing overflows, giving [0.2447, 0.6652, 0.09]. F.cross_entropy goes further and works with the log-sum-exp directly, which is why you should pass it raw logits and never take a softmax yourself first.`,
  `The same idea shows up elsewhere. The 1/sqrt(d_k) scaling keeps attention scores in a range where the softmax does not saturate. Variance-preserving initialisation keeps activations from growing or shrinking exponentially through depth. Mixed precision uses bf16 or fp16 for speed with fp32 accumulation, and fp16 additionally needs loss scaling to stop small gradients underflowing to zero. When a loss suddenly prints nan or inf, suspect an overflow in an exp, a division by a zero variance, or a learning rate that was too high.`],
 analogy:`Like subtracting the average before comparing big numbers: the comparison is the same, but the arithmetic stays inside the range the hardware handles.`,
 codes:[
  {file:'Instead of: computing softmax from exp directly',lang:'py',code:`p = logits.exp() / logits.exp().sum(1, keepdim=True)     # [nan, nan, nan] for logits near 1000`},
  {file:'Try: shift by the maximum, or use the fused ops',lang:'py',code:`z = logits - logits.max(1, keepdim=True).values
p = z.exp() / z.exp().sum(1, keepdim=True)
loss = F.cross_entropy(logits, y)                # takes raw logits; stable by construction`}],
 say:`Any softmax or log-sum-exp must subtract the maximum first, so I use the fused cross-entropy on raw logits.`}
];
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build a scalar autograd engine and its topological backward pass`,
 what:`Implement a Value class from scratch: each operation creates a node that remembers its children and a _backward closure; backward() sorts the graph topologically and applies the chain rule in reverse. This is the micrograd idea (Karpathy's "The spelled-out intro to neural networks and backpropagation"); the code here is written for this lab. The project is in [[src/labs/karpathy]]: Python 3.12, PyTorch and numpy, run on CPU. Before you run it, predict the four gradients by hand.`,
 files:[{name:`micrograd.py (Value)`,lang:`py`,code:`class Value:
    def __init__(self, data, _children=(), _op=''):
        self.data = data
        self.grad = 0.0                     # d(output)/d(this node), filled by backward()
        self._backward = lambda: None       # pushes this node's grad into its children
        self._prev = set(_children)
        self._op = _op

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), '+')
        def _backward():
            self.grad += out.grad           # += : a node used twice receives both contributions
            other.grad += out.grad
        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), '*')
        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad
        out._backward = _backward
        return out

    def __pow__(self, k):
        out = Value(self.data ** k, (self,), f'**{k}')
        def _backward():
            self.grad += k * self.data ** (k - 1) * out.grad
        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), 'tanh')
        def _backward():
            self.grad += (1 - t * t) * out.grad
        out._backward = _backward
        return out

    def relu(self):
        out = Value(self.data if self.data > 0 else 0.0, (self,), 'relu')
        def _backward():
            self.grad += (out.data > 0) * out.grad
        out._backward = _backward
        return out

    def backward(self):
        topo, seen = [], set()
        def build(v):                       # post-order walk: every node comes after its children
            if v not in seen:
                seen.add(v)
                for c in v._prev:
                    build(c)
                topo.append(v)
        build(self)
        self.grad = 1.0                     # d(out)/d(out)
        for v in reversed(topo):            # parents before children
            v._backward()
        return len(topo)

    def __neg__(self): return self * -1
    def __sub__(self, o): return self + (-o)
    def __radd__(self, o): return self + o
    def __rmul__(self, o): return self * o
    def __rsub__(self, o): return (-self) + o
    def __repr__(self): return f'Value(data={self.data:.4f}, grad={self.grad:.4f})'`},
  {name:`cmds/micrograd.py`,lang:`py`,code:`# Step 1: a scalar autograd engine. Predict every gradient by hand before you run this.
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
print(f"\\nreused node: y = {y.data}, dy/dx = {x.grad}  (calculus says 2*3 + 1 = 7)")

# the same neuron in PyTorch
w1, w2, b0 = [torch.tensor(v, dtype=torch.double, requires_grad=True) for v in (-3.0, 1.0, 6.8813735870195432)]
x1, x2 = torch.tensor(2.0, dtype=torch.double), torch.tensor(0.0, dtype=torch.double)
o = torch.tanh(x1 * w1 + x2 * w2 + b0)
o.backward()
W1, W2, B = Value(-3.0), Value(1.0), Value(6.8813735870195432)
out = (Value(2.0) * W1 + Value(0.0) * W2 + B).tanh()
out.backward()
print(f"\\ntanh neuron  output {out.data:.6f} (torch {o.item():.6f})")
print(f"w1.grad  ours {W1.grad:.6f}   torch {w1.grad.item():.6f}")
print(f"w2.grad  ours {W2.grad:.6f}   torch {w2.grad.item():.6f}")
print(f"b.grad   ours {B.grad:.6f}   torch {b0.grad.item():.6f}")`}],
 hood:`The expression has 7 nodes (four leaves, the product, the sum and the final product). dL/da is b*f = 6 and dL/df is a*b + c = 4, which the engine reproduced. The reused-node test is the important one: y = x*x + x at x = 3 has dy/dx = 2x + 1 = 7. Each node pushes its contribution with += because x feeds both the product and the sum; with = the second write would erase the first (debug case 2 shows the wrong answer, 3.0). The tanh neuron matched PyTorch to six decimals: o = tanh(x1*w1 + x2*w2 + b) is 0.707107 with w1.grad 1.0 and b.grad 0.5.`,
 run:{cmd:`$ python lab.py micrograd
L = -8.0   nodes in the graph: 7
dL/da = 6.0  (hand: b*f = 6.0)
dL/db = -4.0  (hand: a*f = -4.0)
dL/dc = -2.0  (hand: f   = -2.0)
dL/df = 4.0  (hand: a*b + c = 4.0)

reused node: y = 12.0, dy/dx = 7.0  (calculus says 2*3 + 1 = 7)

tanh neuron  output 0.707107 (torch 0.707107)
w1.grad  ours 1.000000   torch 1.000000
w2.grad  ours 0.000000   torch 0.000000
b.grad   ours 0.500000   torch 0.500000`}},

{title:`Train a 2-layer MLP on two moons with a manual zero-grad`,
 what:`Build Neuron, Layer-like MLP classes on top of Value, generate two noisy half-moons with numpy, and train with a hinge loss and plain gradient descent. Zero each parameter's gradient yourself before backward(). Predict the parameter count of MLP(2, [8, 8, 1]) and the loss and accuracy of the untrained network.`,
 files:[{name:`micrograd.py (Neuron and MLP)`,lang:`py`,code:`class Neuron:
    def __init__(self, nin, act):
        self.w = [Value(random.uniform(-1, 1)) for _ in range(nin)]
        self.b = Value(0.0)
        self.act = act
    def __call__(self, x):
        s = sum((wi * xi for wi, xi in zip(self.w, x)), self.b)
        return s.tanh() if self.act else s
    def parameters(self): return self.w + [self.b]


class MLP:
    def __init__(self, nin, nouts):
        sizes = [nin] + nouts
        self.layers = [[Neuron(sizes[i], i < len(nouts) - 1) for _ in range(sizes[i + 1])] for i in range(len(nouts))]
    def __call__(self, x):
        for layer in self.layers:
            x = [n(x) for n in layer]
        return x[0] if len(x) == 1 else x
    def parameters(self): return [p for layer in self.layers for n in layer for p in n.parameters()]`},
  {name:`cmds/mlp.py`,lang:`py`,code:`# Step 2: train a 2-layer MLP on two moons with the scalar engine, zeroing gradients by hand.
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
        print(f"step {k:3d}  loss {total.data:.4f}  accuracy {acc * 100:5.1f}%  lr {lr:.3f}")`}],
 hood:`The network has 2*8 + 8 + 8*8 + 8 + 8*1 + 1 = 105 parameters. A scorer near zero would give a hinge loss near 1; this random start gave 1.88 and 22% accuracy, then 88% within 10 steps, and the loss crept down to 0.2957 while accuracy stayed at 88% (the two moons overlap because of the noise). The p.grad = 0.0 line is not decoration: without it each step adds its gradient to the previous one, so the effective step grows and the loss oscillates instead of falling (debug case 1: after 25 steps 0.533 against 0.302).`,
 run:{cmd:`$ python lab.py mlp
X (100, 2)  y (100,)  parameters 105
step   0  loss 1.8825  accuracy  22.0%  lr 0.100
step  10  loss 0.3294  accuracy  88.0%  lr 0.085
step  20  loss 0.3132  accuracy  88.0%  lr 0.070
step  30  loss 0.3053  accuracy  88.0%  lr 0.055
step  40  loss 0.3000  accuracy  88.0%  lr 0.040
step  50  loss 0.2970  accuracy  88.0%  lr 0.025
step  59  loss 0.2957  accuracy  88.0%  lr 0.012`}},

{title:`Build a bigram language model: counts, NLL and torch.multinomial`,
 what:`Read 32,033 names, build the 27x27 count table, normalise it with broadcasting, compute the average negative log-likelihood, sample new names with torch.multinomial, then reproduce the same model as one linear layer on one-hot inputs trained by gradient descent. Predict the loss of a uniform guess and the shapes of N, the one-hot matrix and W.`,
 files:[{name:`cmds/bigram.py`,lang:`py`,code:`# Step 3: a bigram language model, first by counting, then as a one-layer network.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
itos = {i: s for s, i in stoi.items()}
print(f"{len(words)} names, vocabulary {len(stoi)}: {''.join(itos[i] for i in range(27))}")
print(f"a uniform guess costs -ln(1/27) = {-torch.log(torch.tensor(1 / 27)).item():.4f} nats per character")

N = torch.zeros((27, 27), dtype=torch.int32)
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        N[stoi[c1], stoi[c2]] += 1
P = (N + 1).float()                          # +1 smoothing: no probability is exactly zero
P /= P.sum(1, keepdim=True)                  # rows sum to 1: broadcasting (27,27) / (27,1)
print(f"N {tuple(N.shape)}  row sum check {P.sum(1)[:3].tolist()}")
log_lik, n = 0.0, 0
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        log_lik += torch.log(P[stoi[c1], stoi[c2]]); n += 1
print(f"counting model: average NLL = {(-log_lik / n).item():.4f}  over {n} bigrams")

g = torch.Generator().manual_seed(2147483647)
print("samples from the table:", end=' ')
for _ in range(5):
    out, ix = [], 0
    while True:
        ix = torch.multinomial(P[ix], num_samples=1, replacement=True, generator=g).item()
        if ix == 0: break
        out.append(itos[ix])
    print(''.join(out), end='  ')
print()

# the same model as a network: one-hot (N, 27) @ W (27, 27) gives logits
xs, ys = [], []
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        xs.append(stoi[c1]); ys.append(stoi[c2])
xs, ys = torch.tensor(xs), torch.tensor(ys)
W = torch.randn((27, 27), generator=g, requires_grad=True)
print(f"\\nxs {tuple(xs.shape)}  one-hot {tuple(F.one_hot(xs, 27).shape)}  W {tuple(W.shape)}")
for k in range(101):
    xenc = F.one_hot(xs, num_classes=27).float()
    logits = xenc @ W                         # (N, 27) log-counts
    probs = logits.exp() / logits.exp().sum(1, keepdim=True)   # softmax
    loss = -probs[torch.arange(len(ys)), ys].log().mean() + 0.01 * (W ** 2).mean()
    if k % 20 == 0:
        print(f"step {k:3d}  loss {loss.item():.4f}")
    W.grad = None
    loss.backward()
    W.data += -50 * W.grad`}],
 hood:`A uniform guess over 27 symbols costs -ln(1/27) = 3.2958 nats. The counting model reached 2.4544 over 228,146 bigrams, with +1 smoothing so that no bigram has probability zero. P /= P.sum(1, keepdim=True) divides a (27, 27) tensor by a (27, 1) column: the singleton dimension broadcasts across columns, and getting it wrong (dividing by P.sum(0)) normalises columns instead, with no error. The network starts at 3.92 with random weights and reaches 2.4928 after 100 steps: gradient descent rediscovers the counts. Samples such as "momasurailezitynn" look name-like but have no memory beyond one character.`,
 run:{cmd:`$ python lab.py bigram
32033 names, vocabulary 27: .abcdefghijklmnopqrstuvwxyz
a uniform guess costs -ln(1/27) = 3.2958 nats per character
N (27, 27)  row sum check [1.0, 1.0, 1.0]
counting model: average NLL = 2.4544  over 228146 bigrams
samples from the table: cexze  momasurailezitynn  konimittain  llayn  ka  

xs (228146,)  one-hot (228146, 27)  W (27, 27)
step   0  loss 3.9214
step  20  loss 2.5828
step  40  loss 2.5267
step  60  loss 2.5077
step  80  loss 2.4983
step 100  loss 2.4928`}},

{title:`Implement the Bengio et al. (2003) character MLP`,
 what:`Build the train, dev and test splits with a 3-character context, an embedding table C, a hidden tanh layer and an output layer, and train with F.cross_entropy on mini-batches. Predict the shape of Xtr, of C[X] for a batch of 32, and of its view, and count the parameters.`,
 files:[{name:`cmds/bengio.py`,lang:`py`,code:`# Step 4: Bengio et al. (2003), a character-level MLP with an embedding table.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
itos = {i: s for s, i in stoi.items()}
block_size = 3

def build(ws):
    X, Y = [], []
    for w in ws:
        ctx = [0] * block_size
        for ch in w + '.':
            ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
    return torch.tensor(X), torch.tensor(Y)

import random; random.seed(42); random.shuffle(words)
n1, n2 = int(0.8 * len(words)), int(0.9 * len(words))
Xtr, Ytr = build(words[:n1]); Xdev, Ydev = build(words[n1:n2]); Xte, Yte = build(words[n2:])
print(f"Xtr {tuple(Xtr.shape)} Ytr {tuple(Ytr.shape)}   Xdev {tuple(Xdev.shape)}   Xte {tuple(Xte.shape)}")

g = torch.Generator().manual_seed(2147483647)
C = torch.randn((27, 10), generator=g)
W1 = torch.randn((30, 200), generator=g) * (5 / 3) / 30 ** 0.5
b1 = torch.randn(200, generator=g) * 0.01
W2 = torch.randn((200, 27), generator=g) * 0.01
b2 = torch.zeros(27)
params = [C, W1, b1, W2, b2]
for p in params: p.requires_grad = True
print(f"parameters: {sum(p.nelement() for p in params)}")

ix = torch.randint(0, Xtr.shape[0], (32,), generator=g)
emb = C[Xtr[ix]]                              # (32, 3, 10): index into the table with a (32, 3) tensor
print(f"emb {tuple(emb.shape)} -> view {tuple(emb.view(-1, 30).shape)} -> hidden {tuple(torch.tanh(emb.view(-1, 30) @ W1 + b1).shape)}")

def forward(X, Y):
    emb = C[X]
    h = torch.tanh(emb.view(emb.shape[0], -1) @ W1 + b1)
    return F.cross_entropy(h @ W2 + b2, Y)    # fused: never materialises the probabilities

for i in range(20001):
    ix = torch.randint(0, Xtr.shape[0], (32,), generator=g)
    loss = forward(Xtr[ix], Ytr[ix])
    for p in params: p.grad = None
    loss.backward()
    lr = 0.1 if i < 10000 else 0.01
    for p in params: p.data += -lr * p.grad
    if i % 4000 == 0 or i == 20000:
        print(f"{i:6d} / 20000  loss {loss.item():.4f}")
with torch.no_grad():
    print(f"train loss {forward(Xtr, Ytr).item():.4f}   dev loss {forward(Xdev, Ydev).item():.4f}")
print("samples:", end=' ')
for _ in range(5):
    out, ctx = [], [0] * block_size
    while True:
        h = torch.tanh(C[torch.tensor([ctx])].view(1, -1) @ W1 + b1)
        ix = torch.multinomial(F.softmax(h @ W2 + b2, dim=1), 1, generator=g).item()
        ctx = ctx[1:] + [ix]
        if ix == 0: break
        out.append(itos[ix])
    print(''.join(out), end='  ')
print()`}],
 hood:`Xtr is (182625, 3): every 3-character context in 80% of the names. C[Xtr[ix]] indexes a (27, 10) table with a (32, 3) integer tensor and returns (32, 3, 10); view(32, 30) concatenates the three embeddings without copying. The model has 27*10 + 30*200 + 200 + 200*27 + 27 = 11,897 parameters. The loss starts at 3.30, close to -ln(1/27), because W2 was scaled by 0.01; the printed mini-batch losses jump around (2.02, 1.89, 2.19, 1.93) because each batch is only 32 examples, so judge by the full-split numbers: train 2.1519 and dev 2.1725, against 2.45 for the bigram. A dev loss close to the train loss means this small model is under-fitting, not over-fitting.`,
 run:{cmd:`$ python lab.py bengio
Xtr (182625, 3) Ytr (182625,)   Xdev (22655, 3)   Xte (22866, 3)
parameters: 11897
emb (32, 3, 10) -> view (32, 30) -> hidden (32, 200)
     0 / 20000  loss 3.3031
  4000 / 20000  loss 2.5445
  8000 / 20000  loss 2.0203
 12000 / 20000  loss 1.8894
 16000 / 20000  loss 2.1902
 20000 / 20000  loss 1.9293
train loss 2.1519   dev loss 2.1725
samples: riy  chrise  mariy  mitzi  benlin`}},

{title:`Diagnose saturated tanh and fix it with Kaiming initialisation and BatchNorm`,
 what:`Measure the initial loss and the fraction of saturated tanh activations under three initialisations, then write BatchNorm1d by hand with running buffers and see how it behaves in training and evaluation mode. Predict the initial loss when W2 ~ N(0, 1) and the fraction with |h| > 0.99 for W1 ~ N(0, 1).`,
 files:[{name:`cmds/init.py`,lang:`py`,code:`# Step 5: dead tanh neurons, initial loss, Kaiming initialisation and BatchNorm.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
block_size, V = 3, 27
X, Y = [], []
for w in words:
    ctx = [0] * block_size
    for ch in w + '.':
        ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
X, Y = torch.tensor(X), torch.tensor(Y)

print(f"expected initial loss for a uniform guess: -ln(1/{V}) = {-torch.log(torch.tensor(1 / V)).item():.4f}")
def run(w2_scale, w1_scale, label):
    g = torch.Generator().manual_seed(2147483647)
    C = torch.randn((V, 10), generator=g)
    W1 = torch.randn((30, 200), generator=g) * w1_scale
    W2 = torch.randn((200, V), generator=g) * w2_scale
    ix = torch.randint(0, X.shape[0], (32,), generator=g)
    h = torch.tanh(C[X[ix]].view(32, -1) @ W1)
    loss = F.cross_entropy(h @ W2, Y[ix])
    big = torch.tanh(C[X[torch.randint(0, X.shape[0], (2000,), generator=g)]].view(2000, -1) @ W1)   # 2,000 examples
    sat = (big.abs() > 0.99).float().mean().item()
    dead = ((big.abs() > 0.99).float().mean(0) == 1.0).sum().item()   # saturated for every example
    print(f"{label:46s} initial loss {loss.item():8.4f}   |h|>0.99: {sat * 100:5.1f}%   dead neurons: {dead}")
run(1.0, 1.0, "W2 ~ N(0,1), W1 ~ N(0,1)")
run(0.01, 1.0, "W2 scaled to 0.01, W1 ~ N(0,1)")
run(0.01, (5 / 3) / 30 ** 0.5, "W2 scaled to 0.01, W1 Kaiming (5/3)/sqrt(30)")

# gradient through a saturated tanh is (1 - h^2): zero when |h| = 1
g = torch.Generator().manual_seed(2147483647)
x = torch.randn(1000, 30, generator=g)
for label, scale in [("W1 ~ N(0,1)", 1.0), ("W1 Kaiming", (5 / 3) / 30 ** 0.5)]:
    pre = x @ (torch.randn(30, 200, generator=g) * scale)
    h = torch.tanh(pre)
    print(f"{label:14s} pre-activation std {pre.std().item():5.2f}   mean tanh-gradient {(1 - h ** 2).mean().item():.3f}")

# BatchNorm1d written out, with the running buffers
class BatchNorm1d:
    def __init__(self, dim, eps=1e-5, momentum=0.1):
        self.eps, self.momentum, self.training = eps, momentum, True
        self.gamma, self.beta = torch.ones(dim), torch.zeros(dim)
        self.running_mean, self.running_var = torch.zeros(dim), torch.ones(dim)
    def __call__(self, x):
        if self.training:
            mean, var = x.mean(0, keepdim=True), x.var(0, keepdim=True)
        else:
            mean, var = self.running_mean, self.running_var
        out = self.gamma * (x - mean) / torch.sqrt(var + self.eps) + self.beta
        if self.training:
            with torch.no_grad():
                self.running_mean = (1 - self.momentum) * self.running_mean + self.momentum * mean
                self.running_var = (1 - self.momentum) * self.running_var + self.momentum * var
        return out

bn = BatchNorm1d(200)
for _ in range(200):
    bn(torch.randn(32, 200, generator=g) * 3 + 5)
print(f"\\nafter 200 train-mode batches of N(5, 3^2): running_mean[0] = {bn.running_mean[0, 0].item():.3f}, running_var[0] = {bn.running_var[0, 0].item():.3f}")
sample = (torch.randn(1, 200, generator=g) * 3 + 5)
bn.training = False
print(f"eval mode on one example (no batch statistics): output mean {bn(sample).mean().item():+.3f}")`}],
 hood:`With W2 ~ N(0, 1) the first loss was 33.08, ten times the uniform 3.30, because the logits had a large spread and the model was confidently wrong; scaling W2 by 0.01 gave 3.34. Unscaled W1 saturated 61.6% of the hidden units (|h| > 0.99); Kaiming scaling (5/3)/sqrt(30) cut that to 9.9%, and the mean tanh gradient factor 1 - h^2 rose from 0.149 to 0.431. No unit was saturated for all 2,000 examples, so none was fully dead here, but a unit that is stays dead because its gradient is exactly zero. The hand-written BatchNorm's running mean converged to 4.825 and variance to 9.18 for data from N(5, 3^2) (momentum 0.1, 200 batches); in eval mode it normalises with those stored values, so the output does not depend on the batch.`,
 run:{cmd:`$ python lab.py init
expected initial loss for a uniform guess: -ln(1/27) = 3.2958
W2 ~ N(0,1), W1 ~ N(0,1)                       initial loss  33.0814   |h|>0.99:  61.6%   dead neurons: 0
W2 scaled to 0.01, W1 ~ N(0,1)                 initial loss   3.3354   |h|>0.99:  61.6%   dead neurons: 0
W2 scaled to 0.01, W1 Kaiming (5/3)/sqrt(30)   initial loss   3.3399   |h|>0.99:   9.9%   dead neurons: 0
W1 ~ N(0,1)    pre-activation std  5.42   mean tanh-gradient 0.149
W1 Kaiming     pre-activation std  1.66   mean tanh-gradient 0.431

after 200 train-mode batches of N(5, 3^2): running_mean[0] = 4.825, running_var[0] = 9.184
eval mode on one example (no batch statistics): output mean -0.022`}},

{title:`Derive the gradients by hand and check them with max_diff`,
 what:`Run a forward pass that keeps every intermediate (Linear, BatchNorm written as primitive steps, tanh, Linear, cross-entropy), then derive each gradient yourself with no .backward() and compare against autograd. Add a finite-difference check on one weight. Predict the formula and shape of dlogits and the size of the largest difference in float64.`,
 files:[{name:`cmds/backprop.py`,lang:`py`,code:`# Step 6: analytical gradients through cross-entropy, Linear, tanh and BatchNorm, checked against autograd.
import torch, torch.nn.functional as F
torch.manual_seed(42)
n, V, H = 32, 27, 64
x = torch.randn(n, 30)
Y = torch.randint(0, V, (n,))
W1, b1 = torch.randn(30, H, dtype=torch.double) * 0.3, torch.randn(H, dtype=torch.double) * 0.1
W2, b2 = torch.randn(H, V, dtype=torch.double) * 0.3, torch.randn(V, dtype=torch.double) * 0.1
bng, bnb = torch.randn(1, H, dtype=torch.double) * 0.1 + 1.0, torch.randn(1, H, dtype=torch.double) * 0.1
x = x.double()
tensors = dict(W1=W1, b1=b1, W2=W2, b2=b2, bng=bng, bnb=bnb)
for t in tensors.values(): t.requires_grad = True

# forward, keeping every intermediate
hprebn = x @ W1 + b1
bnmean = hprebn.mean(0, keepdim=True)
bndiff = hprebn - bnmean
bnvar = (bndiff ** 2).sum(0, keepdim=True) / (n - 1)       # Bessel's correction
bnvar_inv = (bnvar + 1e-5) ** -0.5
bnraw = bndiff * bnvar_inv
hpreact = bng * bnraw + bnb
h = torch.tanh(hpreact)
logits = h @ W2 + b2
loss = F.cross_entropy(logits, Y)
for t in [hprebn, bnmean, bndiff, bnvar, bnvar_inv, bnraw, hpreact, h, logits]: t.retain_grad()
loss.backward()                                            # the reference answer

def cmp(name, dt, t):
    exact = torch.all(dt == t.grad).item()
    maxdiff = (dt - t.grad).abs().max().item()
    print(f"{name:9s} shape {str(tuple(dt.shape)):10s} exact: {str(exact):5s} approx: {str(torch.allclose(dt, t.grad)):5s} maxdiff: {maxdiff:.2e}")

with torch.no_grad():                                      # now by hand, no .backward()
    dlogits = F.softmax(logits, 1)
    dlogits[range(n), Y] -= 1                              # softmax minus one-hot ...
    dlogits /= n                                           # ... divided by the batch size
    cmp('logits', dlogits, logits)
    dh = dlogits @ W2.T;           cmp('h', dh, h)
    dW2 = h.T @ dlogits;           cmp('W2', dW2, W2)
    db2 = dlogits.sum(0);          cmp('b2', db2, b2)
    dhpreact = (1.0 - h ** 2) * dh; cmp('hpreact', dhpreact, hpreact)
    dbng = (bnraw * dhpreact).sum(0, keepdim=True); cmp('bngain', dbng, bng)
    dbnb = dhpreact.sum(0, keepdim=True);           cmp('bnbias', dbnb, bnb)
    # batchnorm in one expression
    dhprebn = bng * bnvar_inv / n * (n * dhpreact - dhpreact.sum(0) - n / (n - 1) * bnraw * (dhpreact * bnraw).sum(0))
    cmp('hprebn', dhprebn, hprebn)
    dW1 = x.T @ dhprebn;           cmp('W1', dW1, W1)
    db1 = dhprebn.sum(0);          cmp('b1', db1, b1)

# the same check by finite differences on one weight
eps = 1e-6
def f(w):
    W = W1.detach().clone(); W[3, 5] = w
    hp = x @ W + b1.detach()
    m, v = hp.mean(0, keepdim=True), ((hp - hp.mean(0, keepdim=True)) ** 2).sum(0, keepdim=True) / (n - 1)
    hh = torch.tanh(bng.detach() * (hp - m) * (v + 1e-5) ** -0.5 + bnb.detach())
    return F.cross_entropy(hh @ W2.detach() + b2.detach(), Y)
w0 = W1[3, 5].item()
num = (f(w0 + eps) - f(w0 - eps)) / (2 * eps)
print(f"\\nW1[3,5]: finite difference {num.item():+.8f}   analytical {dW1[3, 5].item():+.8f}   autograd {W1.grad[3, 5].item():+.8f}")`}],
 hood:`dlogits is softmax(logits) with 1 subtracted at the correct class, divided by the batch size 32: shape (32, 27). Every manual gradient matched autograd within 4.2e-17 (float64); torch.all(a == b) printed False for each because exact equality is too strict for floating point, which is why the comparison reports allclose and the maximum absolute difference. The finite difference on W1[3, 5] with eps = 1e-6 gave -0.00569688, the same eight digits as the analytical gradient and as autograd. Broadcasting shows up backwards: the bias b2 was added to every row in the forward pass, so its gradient is dlogits.sum(0). BatchNorm's backward is one expression with a (n - 1) correction because the variance used Bessel's correction.`,
 run:{cmd:`$ python lab.py backprop
logits    shape (32, 27)   exact: False approx: True  maxdiff: 3.47e-18
h         shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
W2        shape (64, 27)   exact: False approx: True  maxdiff: 2.78e-17
b2        shape (27,)      exact: False approx: True  maxdiff: 5.20e-18
hpreact   shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
bngain    shape (1, 64)    exact: False approx: True  maxdiff: 6.94e-18
bnbias    shape (1, 64)    exact: False approx: True  maxdiff: 1.39e-17
hprebn    shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
W1        shape (30, 64)   exact: False approx: True  maxdiff: 4.16e-17
b1        shape (64,)      exact: False approx: True  maxdiff: 1.73e-17

W1[3,5]: finite difference -0.00569688   analytical -0.00569688   autograd -0.00569688`}},

{title:`Refactor into a hierarchical WaveNet-style model`,
 what:`Group consecutive characters with a FlattenConsecutive layer, stack three levels, and write BatchNorm for three-dimensional input. Then try the stock nn.BatchNorm1d on a (B, T, C) tensor. Predict the shape after each layer for a batch of 4, and the parameter count.`,
 files:[{name:`cmds/wavenet.py`,lang:`py`,code:`# Step 7: a hierarchical (WaveNet-style) model, and the BatchNorm1d channel-axis trap.
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(42)
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
block_size = 8
import random; random.seed(42); random.shuffle(words)
def build(ws):
    X, Y = [], []
    for w in ws:
        ctx = [0] * block_size
        for ch in w + '.':
            ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
    return torch.tensor(X), torch.tensor(Y)
n1, n2 = int(0.8 * len(words)), int(0.9 * len(words))
Xtr, Ytr = build(words[:n1]); Xdev, Ydev = build(words[n1:n2])

class FlattenConsecutive(nn.Module):                      # (B, T, C) -> (B, T/n, C*n): group neighbours
    def __init__(self, n): super().__init__(); self.n = n
    def forward(self, x):
        B, T, C = x.shape
        x = x.view(B, T // self.n, C * self.n)
        return x.squeeze(1) if x.shape[1] == 1 else x

class BatchNorm1dTC(nn.Module):                           # normalise over (batch, time), keep one value per channel
    def __init__(self, C, eps=1e-5, mom=0.1):
        super().__init__(); self.eps, self.mom = eps, mom
        self.g, self.b = nn.Parameter(torch.ones(C)), nn.Parameter(torch.zeros(C))
        self.register_buffer('rm', torch.zeros(C)); self.register_buffer('rv', torch.ones(C))
    def forward(self, x):
        dims = (0,) if x.ndim == 2 else (0, 1)            # the bug is using (0,) on a (B, T, C) tensor
        if self.training:
            m, v = x.mean(dims, keepdim=True), x.var(dims, keepdim=True)
            with torch.no_grad():
                self.rm = (1 - self.mom) * self.rm + self.mom * m.view(-1); self.rv = (1 - self.mom) * self.rv + self.mom * v.view(-1)
        else:
            m, v = self.rm, self.rv
        return self.g * (x - m) / torch.sqrt(v + self.eps) + self.b

n_emb, n_hid = 10, 68
model = nn.Sequential(
    nn.Embedding(27, n_emb), FlattenConsecutive(2), nn.Linear(n_emb * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    FlattenConsecutive(2), nn.Linear(n_hid * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    FlattenConsecutive(2), nn.Linear(n_hid * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    nn.Linear(n_hid, 27))
with torch.no_grad(): model[-1].weight *= 0.1
print(f"parameters: {sum(p.nelement() for p in model.parameters())}   receptive field: {block_size} characters in 3 levels of 2")
x = Xtr[:4]
print(f"{'input':28s} {tuple(x.shape)}")
for layer in model:
    x = layer(x)
    print(f"{layer.__class__.__name__:28s} {tuple(x.shape)}")

opt = torch.optim.SGD(model.parameters(), lr=0.1)
for i in range(10001):
    ix = torch.randint(0, Xtr.shape[0], (32,))
    loss = F.cross_entropy(model(Xtr[ix]), Ytr[ix])
    opt.zero_grad(set_to_none=True); loss.backward()
    for g in opt.param_groups: g['lr'] = 0.1 if i < 7000 else 0.01
    opt.step()
    if i % 2500 == 0 or i == 10000:
        print(f"{i:6d} / 10000  loss {loss.item():.4f}")
model.eval()
with torch.no_grad():
    print(f"train loss {F.cross_entropy(model(Xtr[:50000]), Ytr[:50000]).item():.4f}   dev loss {F.cross_entropy(model(Xdev), Ydev).item():.4f}")

# the trap: nn.BatchNorm1d wants (B, C, T), not (B, T, C)
x = torch.randn(32, 4, 68)                                # (B, T, C) as produced above
try:
    nn.BatchNorm1d(68)(x)
except RuntimeError as e:
    print("\\nnn.BatchNorm1d(68) on (B, T, C) = (32, 4, 68):", str(e).splitlines()[0])
y = nn.BatchNorm1d(68)(x.transpose(1, 2)).transpose(1, 2)
print(f"after transpose to (B, C, T): output {tuple(y.shape)}, per-channel mean {y.mean((0, 1))[:3].tolist()}")
wrong = x.mean(0, keepdim=True)                           # statistics over the batch axis only
print(f"mean over dim 0 only: shape {tuple(wrong.shape)} = {wrong.shape[1]} separate means per time step; correct is (0, 1): shape {tuple(x.mean((0, 1), keepdim=True).shape)}")`}],
 hood:`Shapes: (4, 8) -> Embedding (4, 8, 10) -> FlattenConsecutive (4, 4, 20) -> Linear (4, 4, 68) -> ... -> (4, 2, 136) -> (4, 2, 68) -> (4, 136) -> (4, 68) -> logits (4, 27). The model has 22,397 parameters and reached train 2.1228 and dev 2.1380, slightly better than the flat MLP (2.17) with fewer parameters. The BatchNorm trap is printed at the end: nn.BatchNorm1d(68) on (32, 4, 68) fails with "running_mean should contain 4 elements not 68", because it reads dimension 1 as the channels. Reducing over dims (0, 1) gives 68 statistics; reducing over dim 0 only gives 4 x 68 = 272, one per time step, which silently changes what is normalised.`,
 run:{cmd:`$ python lab.py wavenet
parameters: 22397   receptive field: 8 characters in 3 levels of 2
input                        (4, 8)
Embedding                    (4, 8, 10)
FlattenConsecutive           (4, 4, 20)
Linear                       (4, 4, 68)
BatchNorm1dTC                (4, 4, 68)
Tanh                         (4, 4, 68)
FlattenConsecutive           (4, 2, 136)
Linear                       (4, 2, 68)
BatchNorm1dTC                (4, 2, 68)
Tanh                         (4, 2, 68)
FlattenConsecutive           (4, 136)
Linear                       (4, 68)
BatchNorm1dTC                (4, 68)
Tanh                         (4, 68)
Linear                       (4, 27)
     0 / 10000  loss 3.3149
  2500 / 10000  loss 2.3338
  5000 / 10000  loss 2.6805
  7500 / 10000  loss 1.9007
 10000 / 10000  loss 2.3449
train loss 2.1228   dev loss 2.1380

nn.BatchNorm1d(68) on (B, T, C) = (32, 4, 68): running_mean should contain 4 elements not 68
after transpose to (B, C, T): output (32, 4, 68), per-channel mean [-1.210719347000122e-08, 2.60770320892334e-08, 1.4901161193847656e-08]
mean over dim 0 only: shape (1, 4, 68) = 4 separate means per time step; correct is (0, 1): shape (1, 1, 68)`}},

{title:`Implement single-head and multi-head causal self-attention`,
 what:`Project x to keys, queries and values, compute scaled scores, apply a lower-triangular mask with masked_fill(-inf), softmax, and weight the values. Check causality by changing future tokens, then concatenate four heads. Predict the shapes and the variance of q @ k^T for head size 16, with and without scaling.`,
 files:[{name:`cmds/attention.py`,lang:`py`,code:`# Step 8: single-head and multi-head causal self-attention, and why the scores are scaled.
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(1337)
B, T, C, hs = 4, 8, 32, 16
x = torch.randn(B, T, C)
key, query, value = (nn.Linear(C, hs, bias=False) for _ in range(3))
k, q, v = key(x), query(x), value(x)
print(f"x {tuple(x.shape)}  k {tuple(k.shape)}  q {tuple(q.shape)}  v {tuple(v.shape)}")
wei = q @ k.transpose(-2, -1)                                  # (B, T, hs) @ (B, hs, T) -> (B, T, T)
print(f"wei {tuple(wei.shape)}")

# variance of the scores, with and without 1/sqrt(head_size), for unit-variance q and k
q1, k1 = torch.randn(B, T, hs), torch.randn(B, T, hs)
raw = q1 @ k1.transpose(-2, -1)
print(f"\\nunit-variance q, k with head_size {hs}:  var(q@k^T) = {raw.var().item():5.2f}   var(q@k^T / sqrt({hs})) = {(raw * hs ** -0.5).var().item():.2f}")
for name, s in [("unscaled", raw), ("scaled", raw * hs ** -0.5)]:
    p = F.softmax(s, dim=-1)
    print(f"  {name:9s} largest softmax weight per row, averaged: {p.max(-1).values.mean().item():.3f}   entropy {(-(p * p.log()).sum(-1)).mean().item():.3f} nats (uniform over {T}: {torch.log(torch.tensor(float(T))).item():.3f})")

tril = torch.tril(torch.ones(T, T))
w = (wei * hs ** -0.5).masked_fill(tril == 0, float('-inf'))
w = F.softmax(w, dim=-1)
out = w @ v
print(f"\\nmasked weights, batch 0 row 3: {[round(a, 3) for a in w[0, 3].tolist()]}   (sum {w[0, 3].sum().item():.3f})")
print(f"out {tuple(out.shape)}")

# causality: changing future tokens must not change earlier outputs
x2 = x.clone(); x2[:, 5:] = torch.randn(B, T - 5, C)
w2 = F.softmax((query(x2) @ key(x2).transpose(-2, -1) * hs ** -0.5).masked_fill(tril == 0, float('-inf')), dim=-1)
out2 = w2 @ value(x2)
print(f"max |out[:, :5] change| when tokens 5..7 are replaced: {(out2[:, :5] - out[:, :5]).abs().max().item():.1e}   (positions 5.. change by {(out2[:, 5:] - out[:, 5:]).abs().max().item():.2f})")

# multi-head: 4 heads of size 8 concatenated back to 32 channels
n_head = 4
heads = nn.ModuleList([nn.ModuleList([nn.Linear(C, C // n_head, bias=False) for _ in range(3)]) for _ in range(n_head)])
outs = []
for hk, hq, hv in heads:
    s = (hq(x) @ hk(x).transpose(-2, -1) * (C // n_head) ** -0.5).masked_fill(tril == 0, float('-inf'))
    outs.append(F.softmax(s, dim=-1) @ hv(x))
cat = torch.cat(outs, dim=-1)
print(f"\\n{n_head} heads of size {C // n_head}: each {tuple(outs[0].shape)}, concatenated {tuple(cat.shape)}, projected {tuple(nn.Linear(C, C)(cat).shape)}")
print(f"parameters: attention block {4 * C * C + C} (q,k,v and output projection), same as one head of size {C}")`},
  {name:`gpt.py (Head)`,lang:`py`,code:`class Head(nn.Module):
    def __init__(self, n_embd, head_size, block_size):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        self.register_buffer('tril', torch.tril(torch.ones(block_size, block_size)))
    def forward(self, x):
        B, T, C = x.shape
        k, q, v = self.key(x), self.query(x), self.value(x)           # each (B, T, hs)
        wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5            # (B, T, T), scaled by 1/sqrt(hs)
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float('-inf'))   # no looking ahead
        wei = F.softmax(wei, dim=-1)                                   # rows sum to 1
        return wei @ v                                                 # (B, T, hs)`}],
 hood:`k, q and v are (4, 8, 16) and the scores are (4, 8, 8). For unit-variance q and k of size 16 the unscaled scores had variance 17.5 and the scaled ones 1.09; softmax of the unscaled scores put on average 0.786 of the weight on the largest entry, the scaled ones 0.375. Row 3 of the masked weights is [0.323, 0.218, 0.244, 0.215, 0, 0, 0, 0] and sums to 1. Replacing tokens 5 to 7 changed outputs 0 to 4 by exactly 0.0 and positions 5 onward by 0.42, which is the causality test to keep. Four heads of size 8 concatenate back to (4, 8, 32); the whole attention block has 4,128 parameters, the same as one head of size 32, so extra heads cost nothing but change what the model can attend to.`,
 run:{cmd:`$ python lab.py attention
x (4, 8, 32)  k (4, 8, 16)  q (4, 8, 16)  v (4, 8, 16)
wei (4, 8, 8)

unit-variance q, k with head_size 16:  var(q@k^T) = 17.47   var(q@k^T / sqrt(16)) = 1.09
  unscaled  largest softmax weight per row, averaged: 0.786   entropy 0.629 nats (uniform over 8: 2.079)
  scaled    largest softmax weight per row, averaged: 0.375   entropy 1.704 nats (uniform over 8: 2.079)

masked weights, batch 0 row 3: [0.323, 0.218, 0.244, 0.215, 0.0, 0.0, 0.0, 0.0]   (sum 1.000)
out (4, 8, 16)
max |out[:, :5] change| when tokens 5..7 are replaced: 0.0e+00   (positions 5.. change by 0.42)

4 heads of size 8: each (4, 8, 8), concatenated (4, 8, 32), projected (4, 8, 32)
parameters: attention block 4128 (q,k,v and output projection), same as one head of size 32`}},

{title:`Assemble the full GPT and train it on TinyShakespeare`,
 what:`Combine token and position embeddings, pre-norm transformer blocks, a final LayerNorm and a linear head, and train a 4-layer, 4-head model on the 1.1 MB TinyShakespeare text with AdamW, warm-up, cosine decay and gradient clipping, tracking train and validation loss. Predict the initial loss, the parameter count, and the KV-cache size of one 64-token sequence in fp32.`,
 files:[{name:`gpt.py (blocks and model)`,lang:`py`,code:`class MultiHead(nn.Module):
    def __init__(self, n_embd, n_head, block_size):
        super().__init__()
        self.heads = nn.ModuleList(Head(n_embd, n_embd // n_head, block_size) for _ in range(n_head))
        self.proj = nn.Linear(n_embd, n_embd)
    def forward(self, x):
        return self.proj(torch.cat([h(x) for h in self.heads], dim=-1))   # concatenate heads, then project


class Block(nn.Module):
    def __init__(self, n_embd, n_head, block_size):
        super().__init__()
        self.sa = MultiHead(n_embd, n_head, block_size)
        self.ffwd = nn.Sequential(nn.Linear(n_embd, 4 * n_embd), nn.GELU(), nn.Linear(4 * n_embd, n_embd))
        self.ln1, self.ln2 = nn.LayerNorm(n_embd), nn.LayerNorm(n_embd)
    def forward(self, x):
        x = x + self.sa(self.ln1(x))                                   # pre-norm residual highway
        return x + self.ffwd(self.ln2(x))


class GPT(nn.Module):
    def __init__(self, vocab, block_size, n_embd, n_head, n_layer):
        super().__init__()
        self.block_size = block_size
        self.tok = nn.Embedding(vocab, n_embd)
        self.pos = nn.Embedding(block_size, n_embd)
        self.blocks = nn.Sequential(*[Block(n_embd, n_head, block_size) for _ in range(n_layer)])
        self.ln_f = nn.LayerNorm(n_embd)
        self.head = nn.Linear(n_embd, vocab)
        self.apply(self._init)
    def _init(self, m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, mean=0.0, std=0.02)
            if isinstance(m, nn.Linear) and m.bias is not None:
                nn.init.zeros_(m.bias)
    def forward(self, idx, targets=None):
        B, T = idx.shape
        x = self.tok(idx) + self.pos(torch.arange(T))                  # (B, T, C)
        x = self.ln_f(self.blocks(x))
        logits = self.head(x)                                          # (B, T, vocab)
        loss = None if targets is None else F.cross_entropy(logits.view(B * T, -1), targets.view(B * T))
        return logits, loss
    @torch.no_grad()
    def generate(self, idx, n):
        for _ in range(n):
            logits, _ = self(idx[:, -self.block_size:])
            idx = torch.cat([idx, torch.multinomial(F.softmax(logits[:, -1, :], dim=-1), 1)], dim=1)
        return idx`},
  {name:`cmds/gpt.py`,lang:`py`,code:`# Step 9: assemble a small GPT and train it on TinyShakespeare, tracking train and validation loss.
import math, time, torch
from gpt import GPT
torch.manual_seed(1337)
text = open('data/input.txt').read()
chars = sorted(set(text)); V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}; itos = {i: c for c, i in stoi.items()}
data = torch.tensor([stoi[c] for c in text])
n = int(0.9 * len(data)); train, val = data[:n], data[n:]
print(f"{len(text):,} characters, vocabulary {V}, train {len(train):,} / val {len(val):,}")
block, batch = 64, 32
def get_batch(split):
    d = train if split == 'train' else val
    ix = torch.randint(len(d) - block, (batch,))
    return torch.stack([d[i:i + block] for i in ix]), torch.stack([d[i + 1:i + block + 1] for i in ix])
model = GPT(V, block, n_embd=64, n_head=4, n_layer=4)
print(f"parameters: {sum(p.numel() for p in model.parameters()):,}")
xb, yb = get_batch('train')
logits, loss = model(xb, yb)
print(f"xb {tuple(xb.shape)}  logits {tuple(logits.shape)}  initial loss {loss.item():.4f}  (-ln(1/{V}) = {math.log(V):.4f})")
@torch.no_grad()
def estimate(split, iters=50):
    model.eval(); ls = []
    for _ in range(iters):
        x, y = get_batch(split); ls.append(model(x, y)[1].item())
    model.train(); return sum(ls) / len(ls)
steps, lr_max, lr_min, warm = 1500, 3e-3, 3e-4, 100
opt = torch.optim.AdamW(model.parameters(), lr=lr_max, weight_decay=0.01)
t0 = time.time()
for it in range(steps + 1):
    lr = lr_max * (it + 1) / warm if it < warm else lr_min + 0.5 * (lr_max - lr_min) * (1 + math.cos(math.pi * (it - warm) / (steps - warm)))
    for g in opt.param_groups: g['lr'] = lr
    if it % 250 == 0:
        print(f"step {it:5d}  train {estimate('train'):.4f}  val {estimate('val'):.4f}  lr {lr:.5f}")
    xb, yb = get_batch('train')
    _, loss = model(xb, yb)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
print(f"trained {steps} steps in {time.time() - t0:.0f} s, last gradient norm before clipping {norm.item():.2f}")
out = model.generate(torch.zeros((1, 1), dtype=torch.long), 240)[0].tolist()
print('sample:\\n' + ''.join(itos[i] for i in out))`}],
 hood:`Initial loss was 4.1721 against -ln(1/65) = 4.1744, as it should be with 0.02-std initialisation. The model has 211,777 parameters. Training took 26 s on CPU: validation loss fell 4.17 -> 2.34 -> 1.99 -> 1.92 -> 1.88 -> 1.84, with training loss ending at 1.67; the growing gap (0.17) is mild over-fitting on a 1 MB text. The samples have the shapes of the play (speaker names in capitals, line breaks) but are not meaningful: 1,500 steps of a 0.2M-parameter model. The per-sequence KV cache would be 2 x 4 layers x 64 channels x 64 tokens x 4 bytes = 131,072 bytes, which is why serving cost scales with context length and batch size, not just parameters.`,
 run:{cmd:`$ python lab.py gpt
1,115,394 characters, vocabulary 65, train 1,003,854 / val 111,540
parameters: 211,777
xb (32, 64)  logits (32, 64, 65)  initial loss 4.1721  (-ln(1/65) = 4.1744)
step     0  train 4.1742  val 4.1717  lr 0.00003
step   250  train 2.3171  val 2.3429  lr 0.00292
step   500  train 2.0568  val 2.1109  lr 0.00249
step   750  train 1.8926  val 1.9872  lr 0.00180
step  1000  train 1.7865  val 1.9184  lr 0.00106
step  1250  train 1.7132  val 1.8790  lr 0.00051
step  1500  train 1.6726  val 1.8383  lr 0.00030
trained 1500 steps in 26 s, last gradient norm before clipping 1.27
sample:

Sen earth, let do mercy from be pestryerenget.
Come?

GLOUCESTER:
Ayy.

MARTIONTANTEZABURET!
As no concurence for you
As lie it to close: bid us, in think I tell,
You made these is'd, cous Rome, tho, and I to that
trim! I must him the so, c`}},

{title:`Implement a UTF-8 BPE tokenizer and verify the round trip`,
 what:`Train byte-level BPE with a GPT-2-style splitting regex on part of TinyShakespeare, then encode, decode and test decode(encode(text)) == text on awkward strings. Predict the UTF-8 byte length of "héllo 👋" and what the round trip must return.`,
 files:[{name:`minbpe.py`,lang:`py`,code:`"""A byte-level BPE tokenizer in the spirit of Karpathy's minbpe, written for this lab."""
import regex as re
from collections import Counter

GPT2_PATTERN = r"""'(?:[sdmt]|ll|ve|re)| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+"""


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
        return b''.join(self.vocab[i] for i in ids).decode('utf-8', errors='replace')`},
  {name:`cmds/bpe.py`,lang:`py`,code:`# Step 10: a byte-level BPE tokenizer from scratch, with a round-trip check.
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
print(f"\\nheld-out text: {len(held.encode('utf-8')):,} bytes -> {len(ids):,} tokens, compression {len(held.encode('utf-8')) / len(ids):.2f}x")
for s in ["hello world", "héllo 👋 안녕", "the king the kingdom", "    indented    code", ""]:
    e = tok.encode(s)
    assert tok.decode(e) == s, s
    print(f"decode(encode({s!r})) == text: True   {len(e)} tokens {e if len(e) <= 14 else str(e[:14]) + '...'}")
assert tok.decode(tok.encode(held)) == held
print(f"round trip on all {len(held):,} held-out characters: True")

print("\\nwhy tokenization causes surprises:")
for s in ["king", " king", "king ", "kings", "12345", "1234567", "12 345"]:
    e = tok.encode(s)
    print(f"  {s!r:11s} -> {[tok.vocab[i].decode('utf-8', errors='replace') for i in e]}")`}],
 hood:`"héllo 👋" is 7 characters and 11 bytes (é is 2 bytes, the emoji 4). Starting from the 256 byte values, 200 merges were learned from 300,000 characters; the first ones are space-letter pairs such as " t", "he", "ou", because the splitting pattern keeps a leading space attached to the following word. Held-out text of 60,000 bytes became 32,877 tokens (1.82x compression), and every round trip held, including emoji and Hangul, since the base alphabet is bytes. Tokenization shows its edges in the last lines: "king" and " king" are different token sequences (a leading space is part of the token), a trailing space is its own token, and the digits of 1234567 are 7 separate tokens here, while a real vocabulary would chunk numbers arbitrarily, which is one reason arithmetic is hard for language models.`,
 run:{cmd:`$ python lab.py bpe
'héllo 👋' in UTF-8: [104, 195, 169, 108, 108, 111, 32, 240, 159, 145, 139]  (7 characters, 11 bytes)
learned 200 merges; vocabulary 456
  merge 256: b' ' + b't' -> b' t'
  merge 257: b'h' + b'e' -> b'he'
  merge 258: b'o' + b'u' -> b'ou'
  merge 259: b' ' + b'a' -> b' a'
  merge 260: b' ' + b's' -> b' s'
  merge 261: b' ' + b'w' -> b' w'
  merge 454: b' the' + b'e' -> b' thee'
  merge 455: b' k' + b'n' -> b' kn'

held-out text: 60,000 bytes -> 32,877 tokens, compression 1.82x
decode(encode('hello world')) == text: True   6 tokens [257, 273, 111, 261, 269, 313]
decode(encode('héllo 👋 안녕')) == text: True   17 tokens [104, 195, 169, 273, 111, 32, 240, 159, 145, 139, 32, 236, 149, 136]...
decode(encode('the king the kingdom')) == text: True   9 tokens [116, 257, 362, 302, 266, 362, 302, 100, 299]
decode(encode('    indented    code')) == text: True   13 tokens [32, 32, 32, 308, 100, 352, 314, 32, 32, 32, 278, 327, 101]
decode(encode('')) == text: True   0 tokens []
round trip on all 60,000 held-out characters: True

why tokenization causes surprises:
  'king'      -> ['k', 'ing']
  ' king'     -> [' k', 'ing']
  'king '     -> ['k', 'ing', ' ']
  'kings'     -> ['k', 'ing', 's']
  '12345'     -> ['1', '2', '3', '4', '5']
  '1234567'   -> ['1', '2', '3', '4', '5', '6', '7']
  '12 345'    -> ['1', '2', ' ', '3', '4', '5']`}},

{title:`Give attention a sense of order, regularise with dropout and schedule the learning rate`,
 what:`Shuffle the tokens of a self-attention layer with and without sinusoidal position encodings, measure how position similarity falls with distance, train a wide MLP on 20 noisy points with and without dropout over five seeds, and print a warm-up plus cosine learning-rate schedule. Predict whether attention alone notices a shuffle and whether dropout lowers held-out loss.`,
 files:[{name:`cmds/position.py`,lang:`py`,code:`import math, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
print("== self-attention alone ignores order: shuffle the tokens, the outputs shuffle the same way")
T, C = 6, 8
Wq, Wk, Wv = [torch.randn(C, C) / math.sqrt(C) for _ in range(3)]
def attn(x):
    q, k, v = x @ Wq, x @ Wk, x @ Wv; w = F.softmax(q @ k.T / math.sqrt(C), dim=-1); return w @ v
x = torch.randn(T, C); perm = torch.randperm(T)
print("permutation:", perm.tolist(), "| max |attn(x[perm]) - attn(x)[perm]| =", f"{(attn(x[perm]) - attn(x)[perm]).abs().max().item():.2e}", "(zero up to float error: no sense of position)")
def sinusoidal(T, C):
    pos = torch.arange(T).unsqueeze(1); i = torch.arange(0, C, 2); div = torch.exp(-math.log(10000.0) * i / C)
    pe = torch.zeros(T, C); pe[:, 0::2] = torch.sin(pos * div); pe[:, 1::2] = torch.cos(pos * div); return pe
pe = sinusoidal(T, C)
print("with sinusoidal positions added to the slots: max |attn(x[perm] + pe) - attn(x + pe)[perm]| =", f"{(attn(x[perm] + pe) - attn(x + pe)[perm]).abs().max().item():.3f}", "(a different order now gives different outputs)")
print("== sinusoidal encodings: similarity falls with distance")
P = sinusoidal(64, 32); sims = [float(P[0] @ P[d] / (P[0].norm() * P[d].norm())) for d in (0, 1, 2, 4, 8, 16, 32)]
print("cosine(position 0, position d) for d = 0,1,2,4,8,16,32:", [round(s, 3) for s in sims])
print("== dropout: a wide MLP on 20 noisy points, mean over 5 seeds (train and held-out loss)")
g = torch.Generator().manual_seed(1)
def data(n): x = torch.rand(n, 1, generator=g) * 6 - 3; return x, torch.sin(x) + 0.3 * torch.randn(n, 1, generator=g)
xtr, ytr = data(20); xte, yte = data(2000)
for p in (0.0, 0.3):
    trs, tes = [], []
    for seed in range(5):
        torch.manual_seed(seed); net = nn.Sequential(nn.Linear(1, 256), nn.ReLU(), nn.Dropout(p), nn.Linear(256, 256), nn.ReLU(), nn.Dropout(p), nn.Linear(256, 1)); opt = torch.optim.Adam(net.parameters(), 3e-3)
        for step in range(2000):
            net.train(); loss = F.mse_loss(net(xtr), ytr); opt.zero_grad(); loss.backward(); opt.step()
        net.eval()
        with torch.no_grad(): trs.append(F.mse_loss(net(xtr), ytr).item()); tes.append(F.mse_loss(net(xte), yte).item())
    print(f"  dropout {p}: train loss {sum(trs) / 5:.3f} | held-out loss {sum(tes) / 5:.3f} (the noise floor is 0.09)")
net.train(); a = net(xtr[:1]); b = net(xtr[:1]); net.eval(); c = net(xtr[:1]); d = net(xtr[:1])
print("  in train mode two forward passes differ:", bool((a != b).any()), "| in eval mode they match:", bool((c == d).all()))
print("== learning-rate schedule: linear warm-up, then cosine decay (peak 6e-4, 100 warm-up steps, 1000 total)")
def lr_at(s, peak=6e-4, warm=100, total=1000, floor=6e-5):
    if s < warm: return peak * (s + 1) / warm
    r = (s - warm) / (total - warm); return floor + 0.5 * (1 + math.cos(math.pi * r)) * (peak - floor)
print({s: round(lr_at(s) * 1e4, 3) for s in (0, 49, 99, 100, 300, 550, 800, 999)}, "(values in units of 1e-4)")`}],
 hood:`Shuffling the tokens changed the outputs only by float error (1.19e-07: the outputs just shuffle with the tokens), so attention alone has no sense of order; adding position encodings to the slots gave a difference of 0.421 for the same shuffle. The cosine between position 0 and position d fell from 1.0 to 0.957, 0.858, 0.729, 0.658 and 0.495 at d = 1, 2, 4, 8 and 16 (and rose to 0.602 at d = 32, because sinusoids are periodic). Over five seeds the 20-point MLP reached train loss 0.003 and held-out loss 0.189 without dropout, and 0.033 and 0.156 with dropout 0.3 (the noise floor is 0.09); in train mode two forward passes differ and in eval mode they match. The schedule rose linearly to 6e-4 at step 99, then decayed by a cosine to 6e-5 at the end.`,
 run:{cmd:`$ python lab.py position
== self-attention alone ignores order: shuffle the tokens, the outputs shuffle the same way
permutation: [4, 1, 0, 2, 5, 3] | max |attn(x[perm]) - attn(x)[perm]| = 1.19e-07 (zero up to float error: no sense of position)
with sinusoidal positions added to the slots: max |attn(x[perm] + pe) - attn(x + pe)[perm]| = 0.421 (a different order now gives different outputs)
== sinusoidal encodings: similarity falls with distance
cosine(position 0, position d) for d = 0,1,2,4,8,16,32: [1.0, 0.957, 0.858, 0.729, 0.658, 0.495, 0.602]
== dropout: a wide MLP on 20 noisy points, mean over 5 seeds (train and held-out loss)
  dropout 0.0: train loss 0.003 | held-out loss 0.189 (the noise floor is 0.09)
  dropout 0.3: train loss 0.033 | held-out loss 0.156 (the noise floor is 0.09)
  in train mode two forward passes differ: True | in eval mode they match: True
== learning-rate schedule: linear warm-up, then cosine decay (peak 6e-4, 100 warm-up steps, 1000 total)
{0: 0.06, 49: 3.0, 99: 6.0, 100: 6.0, 300: 5.368, 550: 3.3, 800: 1.232, 999: 0.6} (values in units of 1e-4)`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'karpathy-q-01',short:`Base vs SFT`,q:`A base model is asked "What is the capital of France?" and continues with three more quiz questions. What explains this?`,
 opts:["It simulates web documents; SFT is what teaches the assistant style","It has no knowledge of France until supervised fine-tuning supplies it","Its context window is far too short to hold both a question and an answer","The reward model penalised short answers during reinforcement learning"],ans:0,
 exp:`Pre-training predicts the next token of web text, so the base model continues a document. SFT on conversations teaches the assistant persona (and the chat template); the knowledge itself comes from pre-training.`},
{id:'karpathy-q-02',short:`RLHF vs RLVR`,q:`Why can RLVR run for far longer than RLHF before the model starts to exploit it?`,
 opts:["Verifiable rewards need far fewer sampled answers for each training prompt","The reward is a checkable result, such as a passing test","RLVR updates only the final layer, so the policy cannot drift much","Human labelers rank every sample, which keeps the scores honest"],ans:1,
 exp:`RLHF optimises a reward model, a neural net that can be gamed after enough steps. A verifier (answer matches, tests pass) cannot be flattered, so training can continue and the model learns long chains of thought.`},
{id:'karpathy-q-03',short:`Counting letters`,q:`Why do language models often miscount the letters in a word?`,
 opts:["Letter counts are never present anywhere in the whole of the training data","Their attention heads cannot attend to more than eight positions","They see token ids spanning several letters, not single characters","Greedy decoding always skips the last character of the word"],ans:2,
 exp:`BPE merges frequent byte sequences into one id, so the word arrives as a few opaque tokens. Spelling the word out with spaces (one token per letter) or using code makes counting reliable.`},
{id:'karpathy-q-04',short:`Hallucination`,q:`What is the most direct fix for a model inventing a fact from a document you own?`,
 opts:["Fine-tune on the question so that the weights will memorise the answer","Raise the sampling temperature so that the answers become more varied","Ask the same question five times and keep whichever answer is longest","Put the document in the context and ask for a quote"],ans:3,
 exp:`Weights hold vague, lossy recollection; tokens in the context are attended to directly. Supplying the source and requiring a quote turns recall into reading and makes errors checkable.`},
{id:'karpathy-q-05',short:`+= in backward`,q:`In a scalar autograd engine, why must _backward accumulate with += rather than assign with =?`,
 opts:["A node used in several places receives a gradient from each consumer","The gradient of a sum is the sum of the two child values in the graph","Python closures copy the gradient, so assignment would never be seen","The topological sort visits each node several times to be safe"],ans:0,
 exp:`For y = x*x + x, x feeds two operations and its gradient is 2x + 1 = 7. With = the lab got 3.0, because each write overwrote the last. Zero the gradients before the next backward pass for the same reason.`},
{id:'karpathy-q-06',short:`Zero grad`,q:`What happens if you forget p.grad = 0.0 before each loss.backward() in a training loop?`,
 opts:["The optimiser ignores the stale gradients and uses only the new batch","Each backward adds to old gradients, so steps grow and training destabilises","The gradients are zeroed automatically at the start of every backward pass call","Only the bias terms keep their old gradients, while weights are reset"],ans:1,
 exp:`Gradients accumulate. In the lab the zeroed run ended at loss 0.302 after 25 steps, the un-zeroed one at 0.533 and oscillating. In PyTorch, optimizer.zero_grad(set_to_none=True) does it.`},
{id:'karpathy-q-07',short:`Initial loss`,q:`A 27-class model starts with loss 33 instead of about 3.30. What is the likely cause?`,
 opts:["The batch size is far too small to estimate the loss with any accuracy","The learning rate is too small to leave the starting point","The output weights are too large, giving confident wrong logits","BatchNorm is running in evaluation mode during the first step"],ans:2,
 exp:`An untrained network should be near uniform: -ln(1/27) = 3.2958. W2 ~ N(0, 1) gave 33.08; scaling it by 0.01 gave 3.34. Large logits mean the first steps are spent shrinking them.`},
{id:'karpathy-q-08',short:`Kaiming scale`,q:`Why is a tanh layer's weight standard deviation set to (5/3) / sqrt(fan_in)?`,
 opts:["To reduce the parameter count of the hidden layer by two thirds or so","To make every weight exactly equal so that no neuron dominates","To guarantee that the layer's outputs are all positive after tanh","To keep activation variance steady and away from saturation"],ans:3,
 exp:`gain / sqrt(fan_in) preserves variance through the layer; 5/3 compensates for tanh squashing. Unscaled weights saturated 61.6% of units (|h| > 0.99), against 9.9% with Kaiming scaling.`},
{id:'karpathy-q-09',short:`Saturated tanh`,q:`Why can a tanh unit stuck at output +1 never recover?`,
 opts:["Its local gradient 1 - h^2 is zero, so no learning signal passes","The optimiser removes weights whose activations equal one","Tanh outputs above 0.99 are clipped to exactly zero in the forward pass","Weight decay drives all of its incoming weights to infinity"],ans:0,
 exp:`d tanh/dx = 1 - h^2, which is 0 at h = ±1. A neuron saturated for every example gets exactly zero gradient and stays dead.`},
{id:'karpathy-q-10',short:`BN train/eval`,q:`What goes wrong if you run inference with BatchNorm still in training mode?`,
 opts:["The running mean and variance are erased after each forward pass","Predictions depend on the other examples in the batch","The gain and bias parameters are reset to one and zero","The layer returns its input unchanged, skipping normalisation"],ans:1,
 exp:`Training mode normalises with the current batch's statistics. The same input gave different logits in batch A and batch B in the lab, and a batch of one raises an error. model.eval() uses the running estimates.`},
{id:'karpathy-q-11',short:`BN axis`,q:`Why does nn.BatchNorm1d(68) fail on a (B, T, C) = (32, 4, 68) tensor?`,
 opts:["It requires the batch size to be larger than the channel count","It only supports two-dimensional inputs with no time axis","It expects channels at dimension 1, i.e. (B, C, T)","It cannot normalise tensors that were produced by a view call"],ans:2,
 exp:`BatchNorm1d reads dim 1 as channels, so it sees 4 channels and complains running_mean should contain 4 elements not 68. Transpose to (B, C, T) or reduce over dims (0, 1) by hand.`},
{id:'karpathy-q-12',short:`dlogits`,q:`What is the gradient of the mean cross-entropy loss with respect to the logits?`,
 opts:["The one-hot target minus the raw logits, not divided by anything","The softmax probabilities of the correct class, summed over the batch","The negative logits, scaled by the learning rate of the optimiser","(softmax(logits) minus the one-hot target) divided by the batch size"],ans:3,
 exp:`dlogits = softmax(logits), with 1 subtracted at the correct class, divided by n. Forgetting the 1/n makes every gradient n times too large.`},
{id:'karpathy-q-13',short:`Broadcast backward`,q:`A bias b of shape (27,) was broadcast over (32, 27) logits in the forward pass. What is its gradient in the backward pass?`,
 opts:["dlogits.sum(0): sum over the broadcast dimension","dlogits.mean(1): mean over the class dimension","dlogits[0]: the first row of the gradient","dlogits.T: the transposed gradient of the logits"],ans:0,
 exp:`Each bias entry was used by all 32 rows, so it receives the sum of 32 contributions. In general, whatever was broadcast forward is summed backward over those dimensions.`},
{id:'karpathy-q-14',short:`Softmax shift`,q:`Why subtract max(logits) before exponentiating in a softmax?`,
 opts:["It makes the largest probability exactly equal to one","It cannot change the result but prevents exp from overflowing","It lowers the entropy of the distribution to improve training","It removes the need for a final normalisation of the outputs"],ans:1,
 exp:`softmax(z) = softmax(z - c). With logits [1000, 1001, 999] the naive version gave [nan, nan, nan]; shifted by the max it gave [0.2447, 0.6652, 0.09].`},
{id:'karpathy-q-15',short:`1/sqrt(d_k)`,q:`Why are attention scores divided by sqrt(d_k)?`,
 opts:["It guarantees that every row of the attention weights is exactly uniform","It makes the attention matrix symmetric so that it can be cached and reused","Unit-variance dot products have variance d_k; scaling avoids saturation","It replaces the causal mask by down-weighting later positions slightly"],ans:2,
 exp:`Var(q . k) = d_k (17.5 for d_k = 16 in the lab, about 255 for 256). Large scores push softmax towards one-hot, where p(1 - p) is tiny and gradients vanish; dividing restores variance 1.`},
{id:'karpathy-q-16',short:`Mask order`,q:`Where must the causal mask be applied relative to the softmax?`,
 opts:["Neither: positions are hidden through the positional embeddings","After it, by multiplying the weights by a triangular matrix","Either way, as the two orders give identical weights","Before it, by filling future scores with -inf"],ans:3,
 exp:`Filling with -inf gives zero weight after softmax and rows that sum to 1. Masking after the softmax left a row summing to 0.396 and let future tokens change earlier outputs by up to 1.1e-2.`},
{id:'karpathy-q-17',short:`Residual stream`,q:`What is the main benefit of the residual connections x = x + f(ln(x)) in a transformer block?`,
 opts:["Gradients flow straight through the additions to early layers","They halve the number of parameters in every attention head","They guarantee that each layer's output has zero mean","They let the model skip the feed-forward layer at inference time"],ans:0,
 exp:`The identity path means each layer adds a small update and the gradient reaches the first layers without passing through every nonlinearity. Pre-norm, as here, keeps this path clean.`},
{id:'karpathy-q-18',short:`Training recipe`,q:`Which set is the standard recipe the lab used to train the GPT stably?`,
 opts:["Plain SGD with a constant learning rate of 1.0 and no clipping whatsoever","AdamW, warm-up with cosine decay, and gradient-norm clipping","Full-batch gradient descent with weight decay turned off entirely","Random restarts every 100 steps, keeping the best validation loss"],ans:1,
 exp:`The lab used AdamW (weight decay 0.01), 100 warm-up steps to 3e-3, cosine decay to 3e-4, and clip_grad_norm_ at 1.0, reaching 1.67 train and 1.84 validation loss.`},
{id:'karpathy-q-19',short:`KV cache`,q:`What does the KV cache save during autoregressive generation, and what does it cost?`,
 opts:["It avoids loading weights from memory, at the cost of slower matrix multiplies","It avoids computing the softmax, at the cost of lower numeric precision","It skips recomputing past keys and values, but memory grows with length","It avoids tokenization of the prompt, at the cost of a larger vocabulary"],ans:2,
 exp:`Keys and values of earlier tokens do not change, so they are stored. The cache is 2 x layers x kv-dimension x tokens x bytes (131,072 bytes for the lab's model at 64 tokens in fp32; about 1.07 GB for an 8B-class model at 8,192 tokens in bf16).`},
{id:'karpathy-q-20',short:`Decode bound`,q:`Why is generating one token at a time usually limited by memory bandwidth, not by FLOPs?`,
 opts:["Mixed precision disables the tensor cores while tokens are generated","The GPU can only run one multiply at a time during autoregressive decoding","The softmax over the vocabulary needs more FLOPs than the whole network","Each token needs all weights and the KV cache read for little arithmetic"],ans:3,
 exp:`With a single token per step the arithmetic intensity (FLOPs per byte read) is low, so speed follows how fast weights and cache stream from memory. Batching requests amortises the weight reads; FlashAttention cuts attention's memory traffic.`},
{id:'karpathy-q-21',short:`Order-blind attention`,q:`The tokens fed to one self-attention layer with no position information are shuffled. What happens to the outputs?`,
 opts:["They shuffle the same way: no sense of order", "They change completely, since the scores depend on the order", "They become zero, because the causal mask hides every token", "Only the first token's output changes, and the rest stay put"],ans:0,
 exp:`The lab's difference was 1.19e-07 (float error); adding sinusoidal position encodings to the slots gave 0.421 for the same shuffle.`},
{id:'karpathy-q-22',short:`Dropout at test time`,q:`After training with dropout 0.3, how should the model run at evaluation time?`,
 opts:["With dropout still on, so that results stay random", "With the learning rate doubled to compensate for dropout", "With half of the weights deleted, to match training", "In eval mode, which turns dropout off"],ans:3,
 exp:`In the lab two forward passes differed in train mode and matched in eval mode; dropout trades a higher training loss for a lower held-out one.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'karpathy-d-01',title:`Loss oscillates and ends higher after 25 steps`,
 symptom:`MLP on two moons, hinge loss, lr 0.1, same seed.
with zeroing   : 1.880 0.341 0.319 0.309 0.302   final 0.302
without zeroing: 1.880 0.648 0.544 0.354 0.533   final 0.533`,
 file:`train.py`,lang:`py`,code:`for k in range(25):
    loss = total_loss(model, X, y)
    loss.backward()                      # look here: where are the old gradients cleared?
    for p in model.parameters():
        p.data -= 0.1 * p.grad`,
 opts:["Gradients accumulate across steps, so each update carries stale history","The learning rate is too small to move the loss after the first step","The hinge loss is not differentiable, so gradients are replaced by noise","The model has too many parameters, so it overfits the training batch"],ans:0,
 exp:`Every backward adds to p.grad. Without p.grad = 0.0 (or zero_grad) before it, each step applies the sum of all previous gradients as well, an effective learning rate that grows. Larger rates or more steps turn the oscillation into divergence.`},
{id:'karpathy-d-02',title:`A reused node gets the wrong gradient`,
 symptom:`y = x*x + x at x = 3
autograd with +=: dy/dx = 7.0 (calculus: 2x + 1 = 7)
this engine    : dy/dx = 3.0
Gradient check on a network where a weight is used twice fails; networks without reuse pass.`,
 file:`engine.py`,lang:`py`,code:`def _backward():
    self.grad = other.data * out.grad      # look here
    other.grad = self.data * out.grad`,
 opts:["It multiplies by out.grad twice, so the result becomes the square of it","It assigns the gradient, so one consumer erases the other","The topological order is reversed, so children run before parents","It never sets the output gradient to one before the backward pass"],ans:1,
 exp:`When x feeds both the product and the sum, each _backward writes x.grad; the last write wins (3.0). Using += adds the contributions: 3 + 3 + 1 = 7.`},
{id:'karpathy-d-03',title:`The first loss is 15, not 3.30`,
 symptom:`vocab 27, hidden 200, batch 32
expected -ln(1/27) = 3.2958
step 0 loss: 15.04    logits std 9.0
(33.08 with the data and seed of the full lab)
the first few thousand steps just shrink the loss`,
 file:`model.py`,lang:`py`,code:`W2 = torch.randn(200, 27)              # look here
b2 = torch.randn(27)
logits = h @ W2 + b2
loss = F.cross_entropy(logits, y)`,
 opts:["cross_entropy was given probabilities instead of raw logits to normalise","The batch is too small, so the cross-entropy estimate is very noisy","The output weights are too large, so the logits are confidently wrong","The embedding table has too few rows to cover the vocabulary"],ans:2,
 exp:`An untrained model should be near uniform. Scaling W2 by 0.1 gave 3.35, by 0.01 gave 3.31 and zeros gave exactly 3.2958; set the last layer small and the bias to zero, and always print the step-0 loss.`},
{id:'karpathy-d-04',title:`62% of the hidden units are saturated`,
 symptom:`h = tanh(x @ W1), W1 ~ N(0, 1)
|h| > 0.99: 62.6%    mean gradient factor (1 - h^2): 0.145
with W1 * 3: 87.0%, 0.049
the loss plateaus early; first-layer gradients are tiny`,
 file:`init.py`,lang:`py`,code:`W1 = torch.randn(30, 200)              # look here: no fan-in scaling
h = torch.tanh(x @ W1 + b1)`,
 opts:["The batch contains many duplicate rows, which saturates all of the units","tanh cannot represent values between zero and one on this input","The bias is too small to shift the activations away from zero","Pre-activations are too large, so tanh sits in its flat region"],ans:3,
 exp:`Pre-activation std was 5.4. Where |h| is near 1 the gradient (1 - h^2) vanishes. Kaiming scaling, W1 * (5/3) / sqrt(30), gave 10.9% saturated and a mean gradient factor of 0.43; a unit saturated for every example is dead for good.`},
{id:'karpathy-d-05',title:`BatchNorm normalises the wrong axis`,
 symptom:`x: (B, T, C) = (32, 4, 68)
x.mean(0) has shape (4, 68): 272 statistics
nn.BatchNorm1d(4) accepts the tensor, running_mean = [-0.003, 0.101, 0.202, 0.306]
nn.BatchNorm1d(68) raises: running_mean should contain 4 elements not 68`,
 file:`layers.py`,lang:`py`,code:`class BatchNorm1d:
    def __call__(self, x):
        mean = x.mean(0, keepdim=True)     # look here: x may be (B, T, C)
        var = x.var(0, keepdim=True)
        return self.gamma * (x - mean) / torch.sqrt(var + self.eps) + self.beta`,
 opts:["It reduces over the batch only: one statistic per time step and channel","It uses the unbiased variance, so the statistics come out slightly too small","It forgets to update the running buffers during the forward pass","It applies the gain before the normalisation instead of after it"],ans:0,
 exp:`For three-dimensional input reduce over (0, 1) to get one mean and variance per channel (shape (1, 1, 68)). nn.BatchNorm1d expects (B, C, T), so transpose, or it silently treats the time axis as channels.`},
{id:'karpathy-d-06',title:`The same input gets different predictions`,
 symptom:`trained net with BatchNorm, batch of 32 random inputs plus one test input
batch A: logits [-0.191, -0.543, -0.646]
batch B: logits [ 0.129, -0.123, -0.827]
a batch of one example: ValueError: Expected more than 1 value per channel when training
model.eval(): [-0.222, -0.439, -0.787] every time`,
 file:`predict.py`,lang:`py`,code:`def predict(model, x):
    with torch.no_grad():                  # look here: which mode is the model in?
        return model(x).argmax(-1)`,
 opts:["no_grad changes the weights of the BatchNorm layer during the call","The model is still in training mode, so BatchNorm uses batch stats","The argmax is applied before the softmax, which reorders all of the classes","The test input is not normalised with the training mean and variance"],ans:1,
 exp:`Training mode normalises with the current batch, so predictions depend on the other rows (and a lone example fails). Call model.eval() before inference so the running mean and variance are used, and model.train() to resume.`},
{id:'karpathy-d-07',title:`Training loss looks great, generation is nonsense`,
 symptom:`tril applied after the softmax: row 2 of the weights sums to 0.396
changing tokens 5..7 moves outputs 0..4 by up to 1.1e-2
(masking before softmax: row sums 1.000, change 0.0)
train loss falls faster than validation loss ever does`,
 file:`attention.py`,lang:`py`,code:`wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5
wei = F.softmax(wei, dim=-1) * tril       # look here
out = wei @ v`,
 opts:["The scores are divided by sqrt(d_k) before the softmax instead of after","The mask is a lower-triangular matrix, but it should be upper-triangular","The mask comes after the softmax, so future scores shape the normaliser","The softmax runs over the batch dimension, not over the positions"],ans:2,
 exp:`The softmax normalised over all T positions, including the future, and zeroing afterwards leaves rows that no longer sum to 1 and weights that depend on future tokens. Fill future scores with -inf before the softmax, then test causality by changing future tokens.`},
{id:'karpathy-d-08',title:`Tokens that glue letters to punctuation`,
 symptom:`BPE trained on 150,000 characters, 120 merges
with the GPT-2 pattern: 2 of 120 merged tokens cross a class boundary
without a pattern     : 14 of 120, e.g. [':\\n', ',\\n', '.\\n\\n', 'US:\\n', 's, ']
the model handles "dog." and "dog!" differently from "dog"`,
 file:`tokenizer.py`,lang:`py`,code:`class Tokenizer:
    def __init__(self):
        self.pattern = None                 # look here: no splitting before merging
    def train(self, text, vocab_size):
        ids = list(text.encode('utf-8'))`,
 opts:["Decoding applies the merges in a different order from the encoder","The merge loop picks the least frequent pair instead of the most frequent one","The base vocabulary is Unicode code points, so rare characters are missing","With no pre-splitting regex, merges can cross words and punctuation"],ans:3,
 exp:`BPE merges the most frequent adjacent pair anywhere in the stream, so without a pattern it glues letters to punctuation and newlines. GPT-2-style patterns split into letters, digits, punctuation and whitespace chunks first, so merges stay inside a chunk; vocabularies get cleaner and numbers and trailing spaces behave more predictably.`},
{id:'karpathy-d-09',title:`The loss is nan after one large step`,
 symptom:`logits = [1000, 1001, 999]
exp(1000) = inf
naive softmax: [nan, nan, nan]
F.cross_entropy(logits, target=1) = 0.4076`,
 file:`softmax.py`,lang:`py`,code:`def softmax(logits):
    e = logits.exp()                        # look here
    return e / e.sum(1, keepdim=True)`,
 opts:["exp overflows to infinity, and inf divided by inf is nan","The sum of the exponentials is zero, so the division is by zero","The logits are integers, which exp cannot convert to a float","The softmax is applied over the batch dimension instead of over the classes"],ans:0,
 exp:`Subtract the row maximum first: softmax is unchanged, the largest exponent is zero and nothing overflows ([0.2447, 0.6652, 0.09]). F.cross_entropy does the log-sum-exp trick for you, so pass it raw logits.`},
{id:'karpathy-d-10',title:`Attention is almost one-hot and learns slowly`,
 symptom:`d_k = 64: var(scores) 65.0 unscaled, 1.02 scaled
average max attention weight 0.871 vs 0.359
gradient factor sum(p(1 - p)): 0.183 vs 0.768
d_k = 256: 0.938 vs 0.359, 0.089 vs 0.769`,
 file:`attention.py`,lang:`py`,code:`wei = q @ k.transpose(-2, -1)              # look here: scores have variance d_k
wei = wei.masked_fill(tril == 0, float('-inf'))
wei = F.softmax(wei, dim=-1)`,
 opts:["The mask is applied before the softmax, which sharpens the weights","The scores are not scaled by 1/sqrt(d_k), so softmax saturates","The keys and queries share one projection matrix, so they are equal","The values are not normalised, so attention outputs grow with length"],ans:1,
 exp:`The variance of q . k grows with d_k, so the softmax becomes nearly one-hot and its gradient p(1 - p) collapses (0.089 at d_k = 256). Multiplying by d_k ** -0.5 restores variance 1 and a gradient factor near 0.77.`}
];
