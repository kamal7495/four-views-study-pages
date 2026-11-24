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
