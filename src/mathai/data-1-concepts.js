/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'vectors',short:'Vectors, dot, cosine',title:`Vectors, dot products and cosine similarity`,
 body:[
  `A vector is a list of numbers, read either as a point or as an arrow. The dot product multiplies matching entries and adds them up; it equals the product of the two lengths and the cosine of the angle between them, which is why it measures how aligned two vectors are. Cosine similarity divides the lengths out and keeps only direction. In the lab, a query pointing at (1, 1) scored 8.00 by dot product against a long document pointing nearly the same way, 7.00 against a long document pointing away (cosine 0.537) and only 1.00 against a short document in exactly the same direction (cosine 1.000): the dot product rewards length.`,
  `That is why embedding search either normalises vectors or uses cosine; with unit-length vectors the two are the same ranking. A model that deliberately lets norms carry information (a popularity or confidence signal) may prefer the raw dot product. Know which one your system uses, because a retrieval bug that returns long documents instead of close ones is a silent failure.`],
 analogy:`Like comparing two people's tastes: the cosine asks whether they like the same things, the raw dot product also asks how strongly they like them.`,
 codes:[
  {file:'Instead of: ranking by the raw dot product',lang:'py',code:`scores = docs @ query                  # long vectors win whatever their direction`},
  {file:'Try: normalise, then the dot product is the cosine',lang:'py',code:`docs_n = docs / np.linalg.norm(docs, axis=1, keepdims=True); q_n = query / np.linalg.norm(query)
scores = docs_n @ q_n                  # in [-1, 1]; ranks by direction only`}],
 say:`The dot product measures alignment times length and cosine similarity keeps only direction, so I normalise embeddings unless length is meant to carry information.`},

{id:'highdim',short:'Norms, high dimensions',title:`Norms, distances and what high dimensions do to them`,
 body:[
  `A norm measures length (the L2 norm is the straight-line distance, the L1 norm adds absolute values) and a distance is the norm of a difference. In low dimensions "near" and "far" are clear. In high dimensions random vectors are almost orthogonal: the lab's cosine between two random vectors had a standard deviation of 0.710 in 2 dimensions, 0.099 in 100 and 0.010 in 10,000, which is 1 divided by the square root of the dimension. Distances concentrate too: the gap between the farthest and the nearest of 1,000 random points relative to the nearest was 39.5 in 2 dimensions and 0.038 in 10,000.`,
  `Real data is not random: it lies near lower-dimensional structure, which is why embeddings work. But the effect explains why distance-based methods degrade as features multiply, why you should reduce dimension or choose the metric carefully, and why a similarity threshold tuned in one embedding space does not transfer to another.`],
 analogy:`Like standing in a huge empty hall: everyone is about equally far from you, so "nearest" tells you little unless the people are really clustered.`,
 codes:[
  {file:'Instead of: assuming a fixed similarity cut-off transfers',lang:'py',code:`if cosine(a, b) > 0.8: same_topic = True        # the right cut-off depends on the model and dimension`},
  {file:'Try: calibrate the threshold on labelled pairs from the same space',lang:'py',code:`pos = [cosine(a, b) for a, b in same_pairs]; neg = [cosine(a, b) for a, b in different_pairs]
threshold = best_cut(pos, neg)                      # and re-check it when the embedding model changes`}],
 say:`In high dimensions random vectors are nearly orthogonal and distances concentrate, so I calibrate similarity thresholds on labelled pairs in the space I actually use.`},

{id:'matrices',short:'Matrices, shapes, rank',title:`Matrices as linear maps: shapes, composition and rank`,
 body:[
  `A matrix is a linear map: it stretches, rotates and mixes vectors, and multiplying matrices composes maps. The shape rule (n by k times k by m gives n by m) is the first thing to check in any deep-learning bug; the lab's B @ A raised a shape error because the inner dimensions disagreed. Most of a transformer is matrix multiplication, so this arithmetic is also where the compute and memory go.`,
  `Rank is the number of independent directions a matrix uses. A 100 by 80 matrix built as a 100 by 3 times a 3 by 80 has rank 3 and can be stored with 540 numbers instead of 8,000 (7%). Low-rank structure is the reason factorisation, embeddings and LoRA adapters save space: if a change to a weight matrix really has low rank, two thin matrices can carry it.`],
 analogy:`Like a recipe book: a huge table of dishes may really be a few base sauces combined in different amounts, and the rank is how many base sauces you need.`,
 codes:[
  {file:'Instead of: a dense matrix for a low-rank effect',lang:'py',code:`W_delta = np.zeros((4096, 4096))          # 16.8 million numbers to learn`},
  {file:'Try: two thin factors',lang:'py',code:`A = np.zeros((8, 4096)); B = np.zeros((4096, 8))      # 65,536 numbers
W_delta = B @ A                                          # rank at most 8`}],
 say:`A matrix is a linear map and its rank counts independent directions; I check shapes first and use low-rank factors when the effect is genuinely low rank.`},

{id:'conditioning',short:'Solving, conditioning',title:`Solving linear systems and why conditioning matters`,
 body:[
  `Solving Ax = b is the core of least squares and many fitting problems. How accurately you can solve it depends on the condition number of A, roughly the amount by which small input errors can be magnified; you lose about log10 of it in correct digits. For the Hilbert matrix the lab recovered the right answer to 3e-14 at n = 4 (condition number 1.55e4), 3.8e-04 at n = 10 (1.6e13) and 0.10 at n = 12 (1.7e16) in float64, and in float32 the error was already 12.9 at n = 8: an answer of the wrong order of magnitude with no warning.`,
  `The normal equations (solve A transposed A) square the condition number: for a degree-11 polynomial design matrix, cond(A) was 1.18e8 and cond(A transposed A) 1.32e16, and the coefficient error was 0.12 against 1.7e-09 for QR and 1.1e-09 for an SVD-based solver. Use library solvers (QR, SVD), not hand-built normal equations, scale and centre features, and treat a huge condition number as a modelling warning, not just a numeric one.`],
 analogy:`Like reading a measurement through a very long lever: the longer the lever, the more a tiny tremor at one end becomes a large swing at the other.`,
 codes:[
  {file:'Instead of: the normal equations',lang:'py',code:`w = np.linalg.solve(A.T @ A, A.T @ y)         # squares the condition number: 1.32e16 here`},
  {file:'Try: a least-squares routine built on QR or SVD',lang:'py',code:`w, *_ = np.linalg.lstsq(A, y, rcond=None)      # coefficient error about 1e-9 on the same problem
print(np.linalg.cond(A))                        # a huge value is a warning in itself`}],
 say:`The condition number tells me how many digits a solve will lose; I use QR or SVD solvers, never hand-built normal equations, and I scale features.`},

{id:'svd',short:'SVD, low rank',title:`Eigenvectors, SVD, PCA and low-rank approximation`,
 body:[
  `The singular value decomposition writes any matrix as rotations and stretches, M = U S V transposed, with the singular values in S in decreasing order. Truncating to the top k gives the best rank-k approximation (Eckart-Young) and is how PCA, latent semantic analysis and many compression schemes work. In the lab a 200 by 200 matrix built from 5 real directions plus noise had singular values of about 222.7, 217.6, 194.1, 182.6 and 177.7, then a drop to 13.7 and a noise plateau near 12.7; keeping rank 5 captured 95.5% of the energy with 5% of the parameters, and the remaining error was the noise.`,
  `This is also the mathematics behind adapters: a weight update built from 4 real directions plus a little noise was approximated with a relative error of 0.053 at rank 4 (3.1% of the parameters) but 0.801 at rank 1 and 0.629 at rank 2. The power method, which repeatedly multiplies by the matrix and normalises, finds the top singular value (201.2 after 1 iteration, 219.7 after 30, true 222.7) and converges slowly when the top two values are close, as they were here.`],
 analogy:`Like finding the main axes of a cloud of points: the first few directions carry the shape, and the rest is fuzz.`,
 codes:[
  {file:'Instead of: keeping every dimension of a noisy matrix',lang:'py',code:`M_clean = M                       # 40,000 numbers, most of them noise`},
  {file:'Try: truncate the SVD at the knee of the singular values',lang:'py',code:`U, s, Vt = np.linalg.svd(M, full_matrices=False)
k = 5; M_k = (U[:, :k] * s[:k]) @ Vt[:k]         # best rank-5 approximation`}],
 say:`SVD gives the best low-rank approximation, with the singular values showing how many directions are real; it underlies PCA and explains why low-rank adapters can work.`},

{id:'derivatives',short:'Derivatives, chain rule',title:`Derivatives, the chain rule and backpropagation`,
 body:[
  `The derivative says how much the output changes per unit change of an input. For a function of many inputs the gradient collects all the partial derivatives, and it points uphill. The chain rule says that the derivative of a composition is the product of the derivatives along the way, and backpropagation is the chain rule applied efficiently from the loss backwards through each layer, reusing intermediate values. For softmax followed by cross-entropy it collapses to something simple: the gradient with respect to the logits is the predicted probabilities minus the one-hot label (the lab's analytic and numeric versions agreed to 3.0e-10).`,
  `Everything in training depends on these products being right, and on how large they are: a long chain of factors below 1 shrinks the gradient (vanishing) and above 1 grows it (exploding), which is what normalisation, residual connections, careful initialisation and gradient clipping manage. Automatic differentiation tools compute exact derivatives of your code; you still need to understand the shape and size of what flows back.`],
 analogy:`Like a chain of gears: the speed at the end is the product of the ratios along the chain, so one slipping gear ruins everything.`,
 codes:[
  {file:'Instead of: forgetting a factor in the hand-written backward pass',lang:'py',code:`dz = dh * (1 - h ** 2) * 0.5               # a stray 0.5: gradients are now silently wrong`},
  {file:'Try: derive, then verify',lang:'py',code:`dz = dh * (1 - h ** 2)                      # d tanh(z) / dz = 1 - tanh(z)^2
dlogits = probs - onehot                    # softmax with cross-entropy`}],
 say:`Backpropagation is the chain rule applied from the loss backwards; for softmax with cross-entropy the logit gradient is the probabilities minus the one-hot label.`},

{id:'gradcheck',short:'Gradient checking',title:`Checking gradients numerically, and the step-size trap`,
 body:[
  `A finite-difference derivative compares the function at two nearby points. The step is a trade-off: too large and the approximation (truncation) error dominates, too small and rounding error does. For sin(x) exp(x) at x = 1 the forward-difference error was 0.144 at h = 0.1, 1.5e-05 at 1e-05, 2.2e-08 at 1e-08 and 0.019 at 1e-14; the central difference (f(x+h) - f(x-h)) / 2h was far better at every step (2.9e-11 at 1e-05) but also fell apart at 1e-14 (error 0.019).`,
  `Use central differences with a step near 1e-5 or 1e-6 in float64 to check a hand-written backward pass, compare relative differences, and check a handful of parameters rather than all of them. The lab's correct two-layer backward pass differed from the numeric gradient by 5.5e-08 and the same code with one wrong factor by 0.33. Gradient checking is a test, not a training method.`],
 analogy:`Like measuring a hill's slope with a spirit level: a tiny ruler picks up every pebble, and a huge one averages the whole hillside.`,
 codes:[
  {file:'Instead of: trusting a hand-written gradient',lang:'py',code:`loss.backward_manual()            # never compared with anything`},
  {file:'Try: a central-difference check on a few parameters',lang:'py',code:`def numeric(i, idx, eps=1e-6):
    p[i][idx] += eps; hi = loss(p); p[i][idx] -= 2 * eps; lo = loss(p); p[i][idx] += eps
    return (hi - lo) / (2 * eps)
assert abs(a - n) / max(abs(a) + abs(n), 1e-12) < 1e-6`}],
 say:`I verify hand-written gradients with central differences at a step near 1e-5, comparing relative error, because forward differences and tiny steps both mislead.`},

{id:'descent',short:'Gradient descent, rate',title:`Gradient descent, the learning rate and conditioning`,
 body:[
  `Gradient descent moves against the gradient: x becomes x minus the learning rate times the gradient. On a quadratic with curvature eigenvalues between 1 and kappa, the largest stable step is 2 divided by kappa; above that the iteration diverges, and the best fixed step is 2 / (1 + kappa), which still needs a number of iterations that grows with kappa. With kappa = 100 a step of 0.0199 converged in 1,375 steps and 0.0201 diverged after 2,777; 0.05 blew up in 20. The iterations to reach 1e-6 were 1 for kappa = 1, 71 for 10, 709 for 100 and 7,082 for 1,000.`,
  `So a badly scaled problem is slow even with the best step, and a step that is slightly too large is a disaster rather than a small loss. That is why features are standardised, why learning-rate warm-up and decay help, and why the sensible search is on a log scale. Second-order (Newton) methods use curvature to solve the quadratic in one step but are expensive for big models. Convexity decides whether the start matters: x^2 and |x| passed the chord test (0 violations in 20,000 trials) and have one minimum, while x^4 - 3x^2 + x failed it 4,133 times and descent from four starts ended in two different minima (-3.5139 and -1.0702). With a constraint, the Lagrangian turns the problem into a stationarity condition: minimising x^2 + y^2 on x + y = 1 gave x = y = 0.5 with the objective gradient parallel to the constraint's, an inequality x <= 1 on (x - 2)^2 was active with multiplier 2.0 and x <= 3 inactive with multiplier 0, and ridge regression (lambda 1, 20 and 200) matched a norm-constrained fit of the same radius to within 1e-15, which is why a penalty and a budget are two views of one problem.`],
 analogy:`Like walking down a long, narrow valley with a fixed stride: a big stride bounces between the walls, a small one barely moves along the floor.`,
 codes:[
  {file:'Instead of: a learning rate chosen by feel, on unscaled features',lang:'py',code:`for t in range(steps): w -= 0.05 * grad(w)        # diverges when the largest curvature is above 40`},
  {file:'Try: standardise, and sweep the rate on a log scale',lang:'py',code:`for lr in (1e-4, 1e-3, 1e-2, 1e-1):
    losses[lr] = run(Xs, y, lr)                      # pick the largest rate that is stable and fast`}],
 say:`Gradient descent diverges above 2 over the largest curvature and slows with the condition number, so I standardise inputs and sweep the learning rate on a log scale.`},

{id:'adam',short:'Momentum, Adam, SGD',title:`Momentum, Adam and stochastic gradients`,
 body:[
  `Momentum keeps a running average of past gradients, which smooths zig-zags across a valley and accelerates along it. Adam adds a per-parameter scale (it divides by a running average of squared gradients), so each coordinate gets a step of a similar size. On the lab's ill-conditioned quadratic Adam needed 189 steps whatever the condition number, because the problem is diagonal and Adam rescales each axis, while plain gradient descent needed 71, 709 and 7,082 and momentum 0.9 (with a hand-set rate) needed 249, 264 and 1,246: momentum is not automatically faster, its rate has to suit the problem. On the Rosenbrock valley, plain descent was still at a value of 3.8e-03 after 5,000 steps, momentum reached 2.0e-10 and Adam 1.0e-23.`,
  `Stochastic gradient descent estimates the gradient from a small batch, which is cheaper and noisy. In the lab with 2,000 rows and 5 epochs at one learning rate, batch size 1 made 2,000 updates per epoch and reached a loss of 0.398, batch size 32 made 62 and reached 0.411, and the full batch made one update per epoch and reached only 0.667: the number of updates matters, not just the number of epochs. The noise has a use (it helps escape poor regions and often generalises well), and a larger batch usually wants a larger rate.`],
 analogy:`Momentum is a heavy ball rolling downhill; Adam is giving every wheel its own gearbox; a mini-batch is judging the road by a handful of test drives.`,
 codes:[
  {file:'Instead of: one rate for every parameter, and the same epochs for every batch size',lang:'py',code:`w -= 0.05 * grad                      # steps ignore the scale of each coordinate`},
  {file:'Try: Adam, with the rate chosen on a log scale',lang:'py',code:`m = b1 * m + (1 - b1) * g; s = b2 * s + (1 - b2) * g * g
w -= lr * (m / (1 - b1 ** t)) / (np.sqrt(s / (1 - b2 ** t)) + 1e-8)`}],
 say:`Momentum and Adam change the effective step per direction, and mini-batches trade noise for more updates; I tune the rate on a log scale and compare optimisers at equal budgets.`},

{id:'bayes',short:'Probability, Bayes',title:`Probability, Bayes' rule and the base rate`,
 body:[
  `Probability measures uncertainty; conditional probability P(A | B) restricts attention to the cases where B holds, and Bayes' rule turns one into the other: P(disease | positive) = P(positive | disease) P(disease) / P(positive). With a prevalence of 1%, a test with 95% sensitivity and a 5% false-positive rate, a positive result means only a 16.1% chance of disease (1,000,000 simulated people gave 16.2%), because the healthy 99% produce far more false positives than the sick 1% produce true ones. A second independent positive test lifts it to 78.5% (simulated 78.6%).`,
  `This base-rate effect governs every rare-event classifier: fraud, defaults, disease, abuse. Aggregation can also invert a comparison (Simpson's paradox): in the lab treatment A beat B in both mild cases (93% against 87%) and severe cases (73% against 69%) but lost overall (78% against 83%), because A was given to many more severe cases. Always ask what population a number describes and how the groups were formed.`],
 analogy:`Like searching for a rare bird: even a very good spotter who sometimes imagines it will mostly report false alarms if the bird is genuinely rare.`,
 codes:[
  {file:'Instead of: reading sensitivity as the chance you are sick',lang:'py',code:`print("95% accurate test, so a positive means 95% sick")        # actually 16%`},
  {file:'Try: apply Bayes with the prevalence',lang:'py',code:`p_pos = sens * prev + fpr * (1 - prev)
p_sick_given_pos = sens * prev / p_pos                  # 0.161 for prev 1%, sens 95%, fpr 5%`}],
 say:`I apply Bayes' rule with the base rate before trusting a positive result, and I check how groups were formed before comparing aggregates.`},

{id:'expectation',short:'Expectation, Monte Carlo, CLT',title:`Expectation, variance, Monte Carlo and the central limit theorem`,
 body:[
  `The expectation is the long-run average and the variance measures spread. Averages of independent samples settle down: the error of a Monte Carlo estimate falls as one over the square root of the number of samples. The lab's estimate of pi from random points had a typical error of 0.098 with 100 samples, 0.017 with 10,000 and 0.0014 with 1,000,000: a hundredfold more samples for a tenfold smaller error. The same square-root law governs evaluation: halving the error of a benchmark score needs four times the test items.`,
  `The central limit theorem says that means of many independent samples are close to normal even when the data are not. Exponential data have a skewness of 2; the skewness of the mean was 0.89 for 5 draws, 0.37 for 30 and 0.15 for 200, matching 2 divided by the square root of n, while the spread of the mean shrank as 1 over root n. That is why normal-theory intervals work for averages of many items and fail for rare events and heavy tails.`],
 analogy:`Like polling: asking more people narrows the margin only slowly, and four times the people gives half the error.`,
 codes:[
  {file:'Instead of: a handful of samples treated as exact',lang:'py',code:`est = (p ** 2).sum(1).__lt__(1).mean() * 4        # 100 samples: error around 0.1`},
  {file:'Try: size the estimate by the error you need',lang:'py',code:`n_needed = (sigma / target_error) ** 2          # error scales as sigma / sqrt(n); halving it needs 4x the samples`}],
 say:`Monte Carlo and test-set errors shrink as one over the square root of the sample size, and the central limit theorem justifies normal intervals for means, not for rare events.`},

{id:'mle',short:'MLE, cross-entropy, KL',title:`Maximum likelihood, cross-entropy and KL divergence`,
 body:[
  `Maximum likelihood picks the parameters that make the observed data most probable. Probabilities of independent items multiply, so use the sum of logs: a product of 1,000 probabilities near 0.1 underflows to 0.0 in float64, while its log is just a sum. For a coin the likelihood peaks at the observed fraction (13 heads in 50 gave 0.26), and for a Gaussian the maximum-likelihood variance divides by n and is biased low: averaged over 100,000 samples of size 5 it was 3.206 against the true 4, a factor of (n-1)/n = 0.8, while dividing by n-1 gave 4.008.`,
  `The cross-entropy loss used in classification is exactly the negative log-likelihood of the true class (both were 1.80041 in the lab); a uniform guess over 4 classes costs ln 4 = 1.386, a model 90% sure and right costs 0.105 and 90% sure and wrong costs 3.40. Entropy measures uncertainty (0.693 nats for a fair coin, 0.325 for a 90/10 coin), KL divergence measures the extra cost of using Q when the truth is P (not symmetric: 0.184 against 0.192 here), and cross-entropy equals entropy plus KL. Softmax temperature controls entropy: 0.094 at 0.25, 0.847 at 1 and 1.080 at 4 for the same logits.`],
 analogy:`Cross-entropy is the cost of describing real events with a code built for the wrong probabilities, so confident mistakes are the most expensive.`,
 codes:[
  {file:'Instead of: multiplying probabilities',lang:'py',code:`likelihood = np.prod(p_true_class)           # underflows to 0.0 for a thousand items`},
  {file:'Try: sum the logs, and use the stable log-softmax',lang:'py',code:`nll = -(logits[np.arange(n), t] - logsumexp(logits, axis=1)).mean()      # cross-entropy = negative log-likelihood`}],
 say:`Maximum likelihood with logs gives cross-entropy loss; KL divergence is its excess over entropy, and confident wrong predictions are punished hardest.`},

{id:'statistics',short:'Statistics',title:`Intervals, the bootstrap, multiple testing and sample size`,
 body:[
  `An interval says how much a number could move with a different sample, but only if its method fits the case. In the lab, with 40 trials, the usual Wald interval covered the truth 92.2%, 91.6%, 86.7% and 55.4% of the time for true rates of 0.5, 0.1, 0.05 and 0.02, where the Wilson interval covered 96.1%, 94.0%, 95.6% and 95.7%. The bootstrap resamples the data to estimate uncertainty for any statistic: 60 skewed observations gave a median of 1.194 with a 95% interval of 0.721 to 1.668 (true median 1.000).`,
  `Many tests, one finding: with 20 independent tests at the 5% level and nothing real going on, the chance of at least one "significant" result is 64.2% (simulated 64.6%), and 99.4% with 100 tests; a Bonferroni correction (divide the level by the number of tests) brought it back to 4.9%. Plan the sample size in advance: seeing a 2-point accuracy difference near 90% needs roughly 3,500 test items per model for 80% power if the comparison is unpaired, and fewer if both models are scored on the same items.`],
 analogy:`Like a lottery with twenty tickets: one winning ticket among twenty is expected, and says nothing about the number you picked.`,
 codes:[
  {file:'Instead of: a Wald interval on a rare rate, and the best of many tests',lang:'py',code:`lo, hi = p - 1.96 * se, p + 1.96 * se        # 55% coverage at p = 0.02, n = 40
winner = min(p_values)                        # one in twenty tests is "significant" by chance`},
  {file:'Try: Wilson or bootstrap, and a correction or a held-out replication',lang:'py',code:`lo, hi = wilson(successes, n)
significant = [p for p in p_values if p < 0.05 / len(p_values)]        # Bonferroni`}],
 say:`I choose intervals that cover properly for the case, correct for how many things I tested, and size the test set before looking at the result.`},

{id:'numerics',short:'Floating point',title:`Numerical stability and floating point`,
 body:[
  `Computers store real numbers with finite precision: float16 has about 3 decimal digits and a largest value of 65,504, float32 about 6 digits and 3.4e38, float64 about 15 digits. Rounding makes 0.1 + 0.2 differ from 0.3, and adding 1 to 1e16 changes nothing. Naive formulas fail in predictable ways. Softmax of the logits 1000, 1001, 1002 gives NaN as computed directly, and [0.09, 0.2447, 0.6652] after subtracting the maximum. The log of a softmax with logits (0, -800) is -inf computed directly and (0, -800) exactly with log-sum-exp. The variance of 100,000 values around 1e9 computed as E[x squared] minus the mean squared was 384.0 against a true 1.0003 from two-pass or Welford's method.`,
  `Habits that avoid these: subtract the maximum before exponentials, work in log space for products of probabilities, use log1p and expm1 for tiny values (log(1 + 1e-16) is 0 and log1p gives 1e-16), accumulate in higher precision, prefer streaming-stable algorithms, and treat NaN and inf as bugs to find at the first appearance. Mixed-precision training uses float16 or bfloat16 for speed with a float32 master copy and loss scaling for exactly these reasons.`],
 analogy:`Like measuring a tiny difference between two huge numbers with a ruler marked in metres: both readings are fine and their difference is noise.`,
 codes:[
  {file:'Instead of: the textbook formulas',lang:'py',code:`p = np.exp(z) / np.exp(z).sum()                   # nan for large logits
var = (x ** 2).mean() - x.mean() ** 2              # 384.0 instead of 1.0 around 1e9`},
  {file:'Try: shift, use logs, use stable algorithms',lang:'py',code:`z = z - z.max(); p = np.exp(z) / np.exp(z).sum()
log_p = z - (z.max() + np.log(np.exp(z - z.max()).sum()))           # log-softmax
var = ((x - x.mean()) ** 2).mean()`}],
 say:`Floating point is finite, so I subtract the maximum before exponentials, work in logs, use log1p and two-pass or streaming variance, and investigate the first NaN.`},

{id:'attention',short:'Attention maths',title:`Putting it together: the mathematics of attention`,
 body:[
  `Attention is the tools above in one formula: softmax of Q times K transposed over the square root of d, times V. The shapes are (batch, tokens, d), the scores are a (tokens by tokens) matrix of dot products, the softmax turns each row into weights that sum to 1, and a causal mask sets scores for later tokens to minus infinity so their weight is exactly 0. A dot product of two unit-variance vectors has variance d, so the scores' standard deviation grows as the square root of d (2.00, 4.00, 8.04, 16.02 and 31.94 for d = 4, 16, 64, 256 and 1,024 in the lab) and without scaling the softmax saturates: the largest of 16 attention weights averaged 0.422, 0.687, 0.845, 0.924 and 0.960, against about 0.24 with the division by the square root of d.`,
  `Saturation matters for learning because the softmax Jacobian, the matrix of derivatives passed backwards, almost vanishes when one weight takes all the mass: its mean norm was 0.3257 at d = 4 and 0.0533 at d = 1,024 unscaled, against about 0.30 at every d once scaled. The scaling factor is not a detail; it keeps attention trainable as the model widens. Add the numerical points (shift before the exponential, use float32 for the softmax) and the matrix ranks and factorisations behind multi-head and low-rank variants, and you can read the formula as arithmetic you understand.`],
 analogy:`Like a voting system where each voter's weight is a dot product: if the scores get too extreme, one voter takes everything and nobody else can influence the result.`,
 codes:[
  {file:'Instead of: unscaled scores',lang:'py',code:`attn = softmax(Q @ K.transpose(0, 2, 1))           # saturates as d grows, gradient vanishes`},
  {file:'Try: scale, mask, then softmax',lang:'py',code:`S = Q @ K.transpose(0, 2, 1) / np.sqrt(d)
S = np.where(causal_mask, -np.inf, S); out = softmax(S) @ V`}],
 say:`Attention divides by the square root of d because dot-product variance grows with d and an unscaled softmax saturates and stops passing gradients.`}
];
