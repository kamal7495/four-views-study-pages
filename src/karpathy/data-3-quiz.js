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
