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
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Compare vectors by dot product and cosine, and watch high dimensions`,
 what:`Compute dot products, norms and cosines of small vectors, rank four documents against a query both ways, and measure how the cosine between random vectors and the spread of distances change with dimension. Predict which document each ranking puts first, and the standard deviation of the cosine in 100 dimensions.`,
 files:[{name:`common.py (cosine, softmax, entropy)`,lang:`py`,code:`import math
import numpy as np
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return c - h, c + h
def cosine(a, b): return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))
def softmax(z, axis=-1): z = z - z.max(axis=axis, keepdims=True); e = np.exp(z); return e / e.sum(axis=axis, keepdims=True)
def entropy(p): p = p[p > 0]; return float(-(p * np.log(p)).sum())`},
  {name:`cmds/vectors.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(0)
print("== dot product, norm and cosine ==")
a, b, c = np.array([1.0, 2.0, 0.0]), np.array([2.0, 4.0, 0.0]), np.array([3.0, 0.0, 4.0])
print("a=%s b=%s (same direction as a, twice as long) c=%s" % (a, b, c))
print("a.b = %.0f, |a| = %.3f, |b| = %.3f, cosine(a,b) = %.3f, cosine(a,c) = %.3f" % (a @ b, np.linalg.norm(a), np.linalg.norm(b), cosine(a, b), cosine(a, c)))
print()
print("== ranking by dot product versus cosine ==")
q = np.array([1.0, 1.0]); docs = {"short, same direction": np.array([1.0, 1.0]) * 0.5, "long, similar direction": np.array([5.0, 3.0]), "long, wrong direction": np.array([9.0, -2.0]), "medium, same direction": np.array([2.0, 2.0])}
print("%-26s %8s %8s" % ("document", "dot", "cosine"))
for k, v in docs.items(): print("%-26s %8.2f %8.3f" % (k, q @ v, cosine(q, v)))
print("by dot product the best match is '%s'; by cosine it is '%s' (ties broken by order)" % (max(docs, key=lambda k: q @ docs[k]), max(docs, key=lambda k: cosine(q, docs[k]))))
print()
print("== random vectors in high dimensions ==")
print("%-8s %22s %26s" % ("dim", "cosine of two random vectors", "distance spread (max-min)/min over 1,000 points"))
for d in (2, 10, 100, 1000, 10000):
    X = r.normal(size=(1000, d)); u, v = r.normal(size=(2000, d)), r.normal(size=(2000, d)); cs = (u * v).sum(1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1))
    q0 = r.normal(size=d); dist = np.linalg.norm(X - q0, axis=1)
    print("%-8d   mean %+.3f, sd %.3f  (1/sqrt(d) = %.3f)   %10.3f" % (d, cs.mean(), cs.std(), 1 / math.sqrt(d), (dist.max() - dist.min()) / dist.min()))
print("in 10,000 dimensions the nearest and the farthest of 1,000 random points are almost the same distance away")`}],
 hood:`By dot product the "long, similar direction" document scored 8.00 and a "long, wrong direction" one 7.00 (cosine 0.537), while the short document in exactly the query's direction scored 1.00; by cosine the two same-direction documents tie at 1.000. For random vectors the cosine has a standard deviation of 0.710 in 2 dimensions, 0.099 in 100 and 0.010 in 10,000 (1 over the square root of the dimension), and the relative gap between the farthest and nearest of 1,000 points falls from 39.5 to 0.568 to 0.038.`,
 run:{cmd:`$ python lab.py vectors
== dot product, norm and cosine ==
a=[1. 2. 0.] b=[2. 4. 0.] (same direction as a, twice as long) c=[3. 0. 4.]
a.b = 10, |a| = 2.236, |b| = 4.472, cosine(a,b) = 1.000, cosine(a,c) = 0.268

== ranking by dot product versus cosine ==
document                        dot   cosine
short, same direction          1.00    1.000
long, similar direction        8.00    0.970
long, wrong direction          7.00    0.537
medium, same direction         4.00    1.000
by dot product the best match is 'long, similar direction'; by cosine it is 'short, same direction' (ties broken by order)

== random vectors in high dimensions ==
dim      cosine of two random vectors distance spread (max-min)/min over 1,000 points
2          mean +0.004, sd 0.710  (1/sqrt(d) = 0.707)       39.496
10         mean +0.002, sd 0.314  (1/sqrt(d) = 0.316)        4.048
100        mean -0.002, sd 0.099  (1/sqrt(d) = 0.100)        0.568
1000       mean -0.000, sd 0.031  (1/sqrt(d) = 0.032)        0.125
10000      mean -0.000, sd 0.010  (1/sqrt(d) = 0.010)        0.038
in 10,000 dimensions the nearest and the farthest of 1,000 random points are almost the same distance away`}},

{title:`Check shapes and rank, and see conditioning destroy a solve`,
 what:`Multiply matrices with compatible and incompatible shapes, build a low-rank matrix as a product of thin factors, solve a Hilbert-matrix system in float64 and float32, and fit a degree-11 polynomial by the normal equations, QR and an SVD-based solver. Predict how many digits are lost as the condition number grows.`,
 files:[{name:`cmds/matrices.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(1)
print("== shapes: (n x k) @ (k x m) = (n x m) ==")
A, B = r.normal(size=(3, 4)), r.normal(size=(4, 2)); print("A %s @ B %s -> %s; B @ A raises: " % (A.shape, B.shape, (A @ B).shape), end="")
try: B @ A
except ValueError as e: print("ValueError (%s)" % str(e)[:60])
U, V = r.normal(size=(100, 3)), r.normal(size=(3, 80)); M = U @ V
print("a 100 x 80 matrix built as (100 x 3) @ (3 x 80): rank %d, parameters in the factors %d against %d in the matrix (%.0f%%)" % (np.linalg.matrix_rank(M), 100 * 3 + 3 * 80, 100 * 80, 100 * (100 * 3 + 3 * 80) / (100 * 80)))
print()
print("== solving Ax = b: conditioning ==")
def hilbert(n): return 1.0 / (np.arange(1, n + 1)[:, None] + np.arange(1, n + 1)[None, :] - 1)
print("%-4s %14s %22s %22s" % ("n", "cond(A)", "rel. error float64", "rel. error float32"))
for n in (4, 8, 10, 12):
    H = hilbert(n); x = np.ones(n); b = H @ x
    e64 = np.linalg.norm(np.linalg.solve(H, b) - x) / np.linalg.norm(x); H32 = H.astype(np.float32); e32 = np.linalg.norm(np.linalg.solve(H32, (H32 @ x.astype(np.float32))) - x) / np.linalg.norm(x)
    print("%-4d %14.2e %22.2e %22.2e" % (n, np.linalg.cond(H), e64, e32))
print("rule of thumb: you lose about log10(cond) digits; float64 has about 16, float32 about 7")
print()
print("== least squares: normal equations square the condition number ==")
x = np.linspace(0, 1, 40); V = np.vander(x, 12, increasing=True); w_true = r.normal(size=12); y = V @ w_true
print("polynomial design matrix 40 x 12: cond(A) = %.2e, cond(A^T A) = %.2e" % (np.linalg.cond(V), np.linalg.cond(V.T @ V)))
w_ne = np.linalg.solve(V.T @ V, V.T @ y); Q, R = np.linalg.qr(V); w_qr = np.linalg.solve(R, Q.T @ y); w_ls = np.linalg.lstsq(V, y, rcond=None)[0]
for name, w in (("normal equations", w_ne), ("QR decomposition", w_qr), ("lstsq (SVD)", w_ls)): print("%-18s residual %.2e   coefficient error %.2e" % (name, np.linalg.norm(V @ w - y), np.linalg.norm(w - w_true) / np.linalg.norm(w_true)))`}],
 hood:`B @ A fails with a shape error because the inner dimensions differ. A 100 x 80 matrix built from a 100 x 3 and a 3 x 80 factor has rank 3 and needs 540 numbers against 8,000 (7%). For the Hilbert matrix the condition number grew from 1.55e4 at n = 4 to 1.72e16 at n = 12, and the relative error of the float64 solution from 3.1e-14 to 0.10; in float32 the error was already 12.9 at n = 8. For the polynomial fit, cond(A) was 1.18e8 and cond(A^T A) 1.32e16, with coefficient errors of 0.12 for the normal equations and 1.7e-09 for QR.`,
 run:{cmd:`$ python lab.py matrices
== shapes: (n x k) @ (k x m) = (n x m) ==
A (3, 4) @ B (4, 2) -> (3, 2); B @ A raises: ValueError (matmul: Input operand 1 has a mismatch in its core dimension)
a 100 x 80 matrix built as (100 x 3) @ (3 x 80): rank 3, parameters in the factors 540 against 8000 in the matrix (7%)

== solving Ax = b: conditioning ==
n           cond(A)     rel. error float64     rel. error float32
4          1.55e+04               3.12e-14               1.02e-04
8          1.53e+10               8.31e-08               1.29e+01
10         1.60e+13               3.81e-04               2.18e+01
12         1.72e+16               1.03e-01               1.12e+01
rule of thumb: you lose about log10(cond) digits; float64 has about 16, float32 about 7

== least squares: normal equations square the condition number ==
polynomial design matrix 40 x 12: cond(A) = 1.18e+08, cond(A^T A) = 1.32e+16
normal equations   residual 3.30e-08   coefficient error 1.20e-01
QR decomposition   residual 1.68e-15   coefficient error 1.67e-09
lstsq (SVD)        residual 3.39e-15   coefficient error 1.06e-09`}},

{title:`Decompose a matrix with the SVD and truncate it`,
 what:`Build a 200 x 200 matrix from 5 real directions plus noise, inspect its singular values, reconstruct it from the top k, run the power method from scratch against the library, and approximate a nearly low-rank weight update. Predict the rank at which the error stops falling.`,
 files:[{name:`cmds/svd.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(2)
n = 200; U = r.normal(size=(n, 5)); V = r.normal(size=(5, n)); M = U @ V + 0.5 * r.normal(size=(n, n))       # rank-5 signal plus noise
s = np.linalg.svd(M, compute_uv=False)
print("a %d x %d matrix: true rank-5 structure plus noise (sd 0.5)" % (n, n))
print("largest singular values: %s ... then a plateau near %.1f" % (np.round(s[:7], 1), s[10]))
print()
Uu, ss, Vt = np.linalg.svd(M, full_matrices=False); fro = np.linalg.norm(M)
print("%-6s %12s %14s %18s" % ("rank", "rel. error", "energy kept", "parameters (%)"))
for k in (1, 2, 5, 10, 50, 200):
    Mk = (Uu[:, :k] * ss[:k]) @ Vt[:k]; print("%-6d %12.3f %13.1f%% %17.1f%%" % (k, np.linalg.norm(M - Mk) / fro, 100 * (ss[:k] ** 2).sum() / (ss ** 2).sum(), 100 * k * (2 * n + 1) / (n * n)))
print("Eckart-Young: the rank-k truncation is the best rank-k approximation; error beyond rank 5 is the noise")
print()
print("== power iteration (from scratch) against the library ==")
x = r.normal(size=n)
for it in range(1, 31):
    x = M.T @ (M @ x); x /= np.linalg.norm(x)
    if it in (1, 3, 10, 30): print("after %2d iterations: estimate of top singular value %.4f   (library %.4f)" % (it, np.linalg.norm(M @ x), s[0]))
print()
print("== a weight update that is nearly low-rank: why LoRA works when it does ==")
true_rank = 4; dW = r.normal(size=(256, true_rank)) @ r.normal(size=(true_rank, 256)) / 10 + 0.01 * r.normal(size=(256, 256)); Ud, sd, Vd = np.linalg.svd(dW, full_matrices=False)
for k in (1, 2, 4, 8, 16): print("rank-%-2d approximation of the update: relative error %.3f, parameters %.1f%% of the full matrix" % (k, np.linalg.norm(dW - (Ud[:, :k] * sd[:k]) @ Vd[:k]) / np.linalg.norm(dW), 100 * k * 512 / 65536))`}],
 hood:`The top five singular values (222.7, 217.6, 194.1, 182.6, 177.7) are far above the noise plateau near 12.7, so rank 5 keeps 95.5% of the energy with 5% of the parameters (relative error 0.213; rank 10 only improves it to 0.203). Power iteration reached 201.2 after 1 step and 219.7 after 30 against the true 222.7: slow because the top two values are close. A weight update with 4 real directions was approximated to a relative error of 0.053 at rank 4 (3.1% of the parameters), but 0.801 at rank 1 and 0.629 at rank 2.`,
 run:{cmd:`$ python lab.py svd
a 200 x 200 matrix: true rank-5 structure plus noise (sd 0.5)
largest singular values: [222.7 217.6 194.1 182.6 177.7  13.7  13.5] ... then a plateau near 12.7

rank     rel. error    energy kept     parameters (%)
1             0.873          23.7%               1.0%
2             0.732          46.4%               2.0%
5             0.213          95.5%               5.0%
10            0.203          95.9%              10.0%
50            0.136          98.2%              50.1%
200           0.000         100.0%             200.5%
Eckart-Young: the rank-k truncation is the best rank-k approximation; error beyond rank 5 is the noise

== power iteration (from scratch) against the library ==
after  1 iterations: estimate of top singular value 201.1557   (library 222.7289)
after  3 iterations: estimate of top singular value 207.6629   (library 222.7289)
after 10 iterations: estimate of top singular value 217.4552   (library 222.7289)
after 30 iterations: estimate of top singular value 219.6716   (library 222.7289)

== a weight update that is nearly low-rank: why LoRA works when it does ==
rank-1  approximation of the update: relative error 0.801, parameters 0.8% of the full matrix
rank-2  approximation of the update: relative error 0.629, parameters 1.6% of the full matrix
rank-4  approximation of the update: relative error 0.053, parameters 3.1% of the full matrix
rank-8  approximation of the update: relative error 0.051, parameters 6.2% of the full matrix
rank-16 approximation of the update: relative error 0.048, parameters 12.5% of the full matrix`}},

{title:`Differentiate numerically and verify a backward pass`,
 what:`Estimate a derivative with forward and central differences across step sizes from 0.1 to 1e-14, then write a two-layer network's backward pass by hand and compare it with numerical gradients, once correct and once with one wrong factor, and check the softmax cross-entropy gradient p - y. Predict the best step size and which version the check catches.`,
 files:[{name:`cmds/gradients.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(3)
print("== derivative by finite differences: step size ==")
f = lambda x: np.sin(x) * np.exp(x); df = lambda x: (np.cos(x) + np.sin(x)) * np.exp(x); x0 = 1.0
print("f(x) = sin(x) exp(x) at x = 1; exact derivative %.12f" % df(x0))
print("%-10s %16s %16s" % ("step h", "forward error", "central error"))
for h in (1e-1, 1e-3, 1e-5, 1e-8, 1e-11, 1e-14):
    print("%-10.0e %16.2e %16.2e" % (h, abs((f(x0 + h) - f(x0)) / h - df(x0)), abs((f(x0 + h) - f(x0 - h)) / (2 * h) - df(x0))))
print("truncation error falls as h shrinks, rounding error grows; central differences are far better at the same step")
print()
print("== a two-layer network: backpropagation by hand, checked numerically ==")
X = r.normal(size=(8, 3)); y = r.normal(size=(8, 1)); W1 = r.normal(size=(3, 4)) * 0.5; b1 = np.zeros(4); W2 = r.normal(size=(4, 1)) * 0.5; b2 = np.zeros(1)
def forward(W1, b1, W2, b2):
    z = X @ W1 + b1; h = np.tanh(z); out = h @ W2 + b2; return z, h, out, 0.5 * ((out - y) ** 2).mean()
def backward(W1, b1, W2, b2, bug=False):
    z, h, out, L = forward(W1, b1, W2, b2); n = len(X); dout = (out - y) / n; dW2 = h.T @ dout; db2 = dout.sum(0); dh = dout @ W2.T; dz = dh * (1 - h ** 2) * (0.5 if bug else 1.0); dW1 = X.T @ dz; db1 = dz.sum(0); return dW1, db1, dW2, db2
params = [W1, b1, W2, b2]
def numeric(i, idx, eps=1e-6):
    p = [q.copy() for q in params]; p[i][idx] += eps; hi = forward(*p)[3]; p[i][idx] -= 2 * eps; lo = forward(*p)[3]; return (hi - lo) / (2 * eps)
for label, bug in (("correct backward pass", False), ("one factor wrong (0.5 on the tanh derivative)", True)):
    g = backward(*params, bug=bug); worst = 0.0
    for i, q in enumerate(params):
        for idx in np.ndindex(*q.shape):
            a, nmr = g[i][idx], numeric(i, idx); worst = max(worst, abs(a - nmr) / max(abs(a) + abs(nmr), 1e-12))
    print("%-48s largest relative difference between analytic and numeric gradient: %.1e" % (label, worst))
print("a correct implementation agrees to about 1e-7 or better here; a wrong one disagrees by orders of magnitude more")
print()
print("== softmax with cross-entropy: the gradient is p - y ==")
z = r.normal(size=5); t = 2; p = softmax(z); loss = lambda z: -np.log(softmax(z)[t]); g = p.copy(); g[t] -= 1
num = np.array([(loss(z + 1e-6 * np.eye(5)[i]) - loss(z - 1e-6 * np.eye(5)[i])) / 2e-6 for i in range(5)])
print("analytic p - y: %s" % np.round(g, 6)); print("numeric:       %s" % np.round(num, 6)); print("max difference %.1e" % np.abs(g - num).max())`}],
 hood:`The forward-difference error fell from 0.144 at h = 0.1 to 2.2e-08 at 1e-08 and then rose to 0.019 at 1e-14 as rounding error took over; the central difference was 2.7e-03 at 0.1, 2.9e-11 at 1e-05 and also failed at 1e-14 (0.019). The correct backward pass differed from the numeric gradient by at most 5.5e-08 and the version with a stray 0.5 factor by 0.33. For softmax with cross-entropy the analytic gradient (probabilities minus the one-hot label) matched the numeric one to 3.0e-10.`,
 run:{cmd:`$ python lab.py gradients
== derivative by finite differences: step size ==
f(x) = sin(x) exp(x) at x = 1; exact derivative 3.756049227095
step h        forward error    central error
1e-01              1.44e-01         2.74e-03
1e-03              1.47e-03         2.73e-07
1e-05              1.47e-05         2.87e-11
1e-08              2.21e-08         1.05e-10
1e-11              1.29e-05         9.30e-06
1e-14              1.87e-02         1.87e-02
truncation error falls as h shrinks, rounding error grows; central differences are far better at the same step

== a two-layer network: backpropagation by hand, checked numerically ==
correct backward pass                            largest relative difference between analytic and numeric gradient: 5.5e-08
one factor wrong (0.5 on the tanh derivative)    largest relative difference between analytic and numeric gradient: 3.3e-01
a correct implementation agrees to about 1e-7 or better here; a wrong one disagrees by orders of magnitude more

== softmax with cross-entropy: the gradient is p - y ==
analytic p - y: [ 0.167272  0.418818 -0.8878    0.054593  0.247117]
numeric:       [ 0.167272  0.418818 -0.8878    0.054593  0.247117]
max difference 3.0e-10`}},

{title:`Optimise: step sizes, conditioning, momentum, Adam and batches`,
 what:`Run gradient descent, momentum, Adam and (on a quadratic) Newton's method on problems with condition numbers from 1 to 1,000, scan step sizes around the stability limit, run the optimisers on the Rosenbrock valley, and train a logistic regression with batch sizes 1, 32 and 2,000. Predict how iteration counts scale with the condition number.`,
 files:[{name:`cmds/optim.py`,lang:`py`,code:`from common import *
def run(grad, x0, lr, steps, tol=1e-6, f=None, mom=0.0, adam=False, b1=0.9, b2=0.999, eps=1e-8):
    x = x0.copy(); v = np.zeros_like(x); m = np.zeros_like(x); s = np.zeros_like(x)
    for t in range(1, steps + 1):
        g = grad(x)
        if adam: m = b1 * m + (1 - b1) * g; s = b2 * s + (1 - b2) * g * g; x = x - lr * (m / (1 - b1 ** t)) / (np.sqrt(s / (1 - b2 ** t)) + eps)
        else: v = mom * v + g; x = x - lr * v
        if not np.all(np.isfinite(x)) or np.abs(x).max() > 1e12: return t, None
        if np.linalg.norm(x) < tol: return t, x
    return steps, x
print("== gradient descent on f(x) = 0.5 (x1^2 + kappa x2^2): steps to reach |x| < 1e-6 from (1, 1) ==")
print("the Hessian has eigenvalues 1 and kappa, so the largest stable step is 2/kappa and the best fixed step is 2/(1+kappa)")
print("%-8s %12s %12s %18s %10s" % ("kappa", "plain GD", "momentum 0.9", "Adam (lr 0.1)", "Newton"))
for kappa in (1, 10, 100, 1000):
    H = np.diag([1.0, kappa]); grad = lambda x: H @ x; x0 = np.array([1.0, 1.0])
    gd, _ = run(grad, x0, 2 / (1 + kappa), 200000)
    mo, _ = run(grad, x0, 1 / kappa, 200000, mom=0.9) if kappa > 1 else (None, None)
    ad, _ = run(grad, x0, 0.1, 200000, adam=True)
    nt = 1                                                  # Newton: x - H^-1 g = 0 in one step on a quadratic
    print("%-8d %12d %12s %18s %10d" % (kappa, gd, "-" if mo is None else str(mo), str(ad) if ad < 200000 else ">200000", nt))
print()
print("== the learning rate: kappa = 100, step sizes around the stability limit 2/kappa = 0.02 ==")
H = np.diag([1.0, 100.0]); grad = lambda x: H @ x
for lr in (0.001, 0.01, 0.0199, 0.0201, 0.05):
    n, x = run(grad, np.array([1.0, 1.0]), lr, 5000)
    print("lr %-7.4f %s" % (lr, "diverges after %d steps" % n if x is None else ("converged in %d steps" % n if n < 5000 else "not converged after 5000 steps (|x| = %.1e)" % np.linalg.norm(x))))
print()
print("== Rosenbrock valley f = (1-x)^2 + 100 (y - x^2)^2, start (-1.2, 1), optimum (1, 1) ==")
fr = lambda p: (1 - p[0]) ** 2 + 100 * (p[1] - p[0] ** 2) ** 2
gr = lambda p: np.array([-2 * (1 - p[0]) - 400 * p[0] * (p[1] - p[0] ** 2), 200 * (p[1] - p[0] ** 2)])
for label, kw in (("plain GD lr 0.001", dict(lr=0.001)), ("momentum 0.9, lr 0.0005", dict(lr=0.0005, mom=0.9)), ("Adam lr 0.02", dict(lr=0.02, adam=True))):
    x = np.array([-1.2, 1.0]); v = np.zeros(2); m = np.zeros(2); s = np.zeros(2)
    for t in range(1, 5001):
        g = gr(x)
        if kw.get("adam"): m = 0.9 * m + 0.1 * g; s = 0.999 * s + 0.001 * g * g; x = x - kw["lr"] * (m / (1 - 0.9 ** t)) / (np.sqrt(s / (1 - 0.999 ** t)) + 1e-8)
        else: v = kw.get("mom", 0.0) * v + g; x = x - kw["lr"] * v
    print("%-26s after 5,000 steps: f = %.2e, position (%.3f, %.3f)" % (label, fr(x), x[0], x[1]))
print()
print("== stochastic gradients: logistic regression on 2,000 rows, 5 epochs, lr 0.05 ==")
r = np.random.default_rng(4); X = r.normal(size=(2000, 5)); wt = np.array([1.5, -2.0, 0.5, 0.0, 1.0]); y = (r.random(2000) < 1 / (1 + np.exp(-(X @ wt)))).astype(float)
def loss(w): p = 1 / (1 + np.exp(-(X @ w))); return float(-(y * np.log(p + 1e-12) + (1 - y) * np.log(1 - p + 1e-12)).mean())
for bs in (1, 32, 2000):
    ls = []
    for seed in range(5):
        rr = np.random.default_rng(seed); w = np.zeros(5)
        for ep in range(5):
            idx = rr.permutation(2000)
            for i in range(0, 2000, bs): b = idx[i:i + bs]; p = 1 / (1 + np.exp(-(X[b] @ w))); w -= 0.05 * X[b].T @ (p - y[b]) / len(b)
        ls.append(loss(w))
    print("batch size %-5d final loss mean %.4f, spread across 5 seeds %.4f, updates per epoch %d" % (bs, np.mean(ls), max(ls) - min(ls), 2000 // bs))`}],
 hood:`Plain descent with the best fixed step needed 1, 71, 709 and 7,082 iterations for condition numbers 1, 10, 100 and 1,000; momentum 0.9 with a hand-set rate needed 249, 264 and 1,246 (slower at 10); Adam took 189 whatever the condition number on this diagonal problem; Newton needed 1. For condition number 100 a step of 0.0199 converged in 1,375 steps, 0.0201 diverged after 2,777 and 0.05 after 20. On Rosenbrock plain descent reached 3.8e-03 in 5,000 steps, momentum 2.0e-10 and Adam 1.0e-23. Batch 1 made 2,000 updates an epoch and reached a loss of 0.398, batch 32 reached 0.411 and the full batch only 0.667.`,
 run:{cmd:`$ python lab.py optim
== gradient descent on f(x) = 0.5 (x1^2 + kappa x2^2): steps to reach |x| < 1e-6 from (1, 1) ==
the Hessian has eigenvalues 1 and kappa, so the largest stable step is 2/kappa and the best fixed step is 2/(1+kappa)
kappa        plain GD momentum 0.9      Adam (lr 0.1)     Newton
1                   1            -                189          1
10                 71          249                189          1
100               709          264                189          1
1000             7082         1246                189          1

== the learning rate: kappa = 100, step sizes around the stability limit 2/kappa = 0.02 ==
lr 0.0010  not converged after 5000 steps (|x| = 6.7e-03)
lr 0.0100  converged in 1375 steps
lr 0.0199  converged in 1375 steps
lr 0.0201  diverges after 2777 steps
lr 0.0500  diverges after 20 steps

== Rosenbrock valley f = (1-x)^2 + 100 (y - x^2)^2, start (-1.2, 1), optimum (1, 1) ==
plain GD lr 0.001          after 5,000 steps: f = 3.76e-03, position (0.939, 0.881)
momentum 0.9, lr 0.0005    after 5,000 steps: f = 1.97e-10, position (1.000, 1.000)
Adam lr 0.02               after 5,000 steps: f = 1.02e-23, position (1.000, 1.000)

== stochastic gradients: logistic regression on 2,000 rows, 5 epochs, lr 0.05 ==
batch size 1     final loss mean 0.3983, spread across 5 seeds 0.0050, updates per epoch 2000
batch size 32    final loss mean 0.4109, spread across 5 seeds 0.0003, updates per epoch 62
batch size 2000  final loss mean 0.6667, spread across 5 seeds 0.0000, updates per epoch 1`}},

{title:`Apply Bayes' rule and simulate it`,
 what:`Compute the probability of disease given a positive test for a 1% prevalence, 95% sensitivity and 5% false-positive rate, check it by simulating a million people, add a second independent test, measure Monte Carlo error against the number of samples, and reproduce the birthday problem and a Simpson's-paradox table. Predict the posterior before you run it.`,
 files:[{name:`cmds/prob.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(5)
print("== Bayes' rule and the base rate ==")
prev, sens, fpr = 0.01, 0.95, 0.05
pos = sens * prev + fpr * (1 - prev); post = sens * prev / pos
print("prevalence %.0f%%, sensitivity %.0f%%, false positive rate %.0f%%" % (100 * prev, 100 * sens, 100 * fpr))
print("P(positive) = %.4f; P(disease | positive) = %.4f" % (pos, post))
N = 1_000_000; d = r.random(N) < prev; t = np.where(d, r.random(N) < sens, r.random(N) < fpr)
print("simulation of %s people: %d positives, %d of them sick = %.4f" % (format(N, ","), t.sum(), (t & d).sum(), (t & d).sum() / t.sum()))
t2 = np.where(d, r.random(N) < sens, r.random(N) < fpr); both = t & t2
print("two independent positive tests: exact %.4f, simulated %.4f" % (sens * sens * prev / (sens * sens * prev + fpr * fpr * (1 - prev)), (both & d).sum() / both.sum()))
print()
print("== Monte Carlo error falls as 1 / sqrt(n) ==")
print("%-10s %16s %18s" % ("samples", "pi estimate (mean of 20 runs) error", "typical |error|"))
for n in (100, 10000, 1000000):
    errs = []
    for _ in range(20): p = r.random((n, 2)); errs.append(4 * ((p ** 2).sum(1) < 1).mean() - math.pi)
    print("%-10s %16.5f %22.5f   (1/sqrt(n) = %.5f)" % (format(n, ","), math.pi + np.mean(errs), np.mean(np.abs(errs)), 1 / math.sqrt(n)))
print()
print("== the birthday problem: formula against simulation ==")
for n in (10, 23, 40):
    exact = 1 - np.prod([(365 - i) / 365 for i in range(n)]); sim = np.mean([len(set(r.integers(0, 365, n))) < n for _ in range(20000)]); print("%2d people: P(shared birthday) exact %.3f, simulated %.3f" % (n, exact, sim))
print()
print("== Simpson's paradox: a treatment that wins in each group and loses overall ==")
g = {"mild cases": ((81, 87), (234, 270)), "severe cases": ((192, 263), (55, 80))}
print("%-14s %20s %20s" % ("group", "treatment A success", "treatment B success"))
ta = tb = na = nb = 0
for k, ((sa, la), (sb, lb)) in g.items(): print("%-14s %12d/%-4d %5.0f%% %9d/%-4d %5.0f%%" % (k, sa, la, 100 * sa / la, sb, lb, 100 * sb / lb)); ta += sa; na += la; tb += sb; nb += lb
print("%-14s %12d/%-4d %5.0f%% %9d/%-4d %5.0f%%" % ("all patients", ta, na, 100 * ta / na, tb, nb, 100 * tb / nb))
print("A is better in both groups, B looks better overall, because A was given to far more severe cases")`}],
 hood:`P(disease | positive) is 0.1610 exactly and 0.1617 in a simulation of 1,000,000 people; two independent positive tests give 0.7848 (simulated 0.7861). The error of a Monte Carlo estimate of pi was about 0.098 with 100 samples, 0.017 with 10,000 and 0.0014 with 1,000,000. With 23 people the chance of a shared birthday is 0.507 (simulated 0.516). In the Simpson's example treatment A won in both groups (93% against 87%, and 73% against 69%) and lost overall (78% against 83%), because it was given to far more severe cases.`,
 run:{cmd:`$ python lab.py prob
== Bayes' rule and the base rate ==
prevalence 1%, sensitivity 95%, false positive rate 5%
P(positive) = 0.0590; P(disease | positive) = 0.1610
simulation of 1,000,000 people: 58782 positives, 9505 of them sick = 0.1617
two independent positive tests: exact 0.7848, simulated 0.7861

== Monte Carlo error falls as 1 / sqrt(n) ==
samples    pi estimate (mean of 20 runs) error    typical |error|
100                 3.14800                0.09784   (1/sqrt(n) = 0.10000)
10,000              3.14268                0.01712   (1/sqrt(n) = 0.01000)
1,000,000           3.14197                0.00139   (1/sqrt(n) = 0.00100)

== the birthday problem: formula against simulation ==
10 people: P(shared birthday) exact 0.117, simulated 0.120
23 people: P(shared birthday) exact 0.507, simulated 0.516
40 people: P(shared birthday) exact 0.891, simulated 0.890

== Simpson's paradox: a treatment that wins in each group and loses overall ==
group           treatment A success  treatment B success
mild cases               81/87      93%       234/270     87%
severe cases            192/263     73%        55/80      69%
all patients            273/350     78%       289/350     83%
A is better in both groups, B looks better overall, because A was given to far more severe cases`}},

{title:`Derive cross-entropy and KL divergence from likelihood`,
 what:`Fit a coin and a Gaussian by maximum likelihood, show that the (n-1) correction removes the bias of the variance, verify that cross-entropy with one-hot labels equals the negative log-likelihood of the true class, compute entropy and KL divergence in both directions, and change the softmax temperature. Predict the sign and size of the variance bias.`,
 files:[{name:`cmds/dist.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(6)
print("== maximum likelihood for a coin and for a Gaussian ==")
flips = (r.random(50) < 0.3).astype(int); k = flips.sum(); phat = k / len(flips)
ps = np.linspace(0.01, 0.99, 99); ll = k * np.log(ps) + (len(flips) - k) * np.log(1 - ps)
print("50 flips of a coin with true p = 0.3: %d heads; the log-likelihood peaks at p = %.2f (closed form k/n = %.2f)" % (k, ps[ll.argmax()], phat))
print("likelihood is a product, so use the sum of logs: the product of 50 probabilities near 0.1 is %.1e, which float64 handles, but 1,000 of them underflows to %s" % (np.prod(np.full(50, 0.1)), np.prod(np.full(1000, 0.1))))
x = r.normal(5, 2, 8)
print("Gaussian with true mean 5 and variance 4, n = 8 samples: MLE variance (divide by n) %.2f, unbiased (divide by n-1) %.2f" % (x.var(), x.var(ddof=1)))
est_ml = est_ub = 0.0; T = 100000
for _ in range(1): X = r.normal(5, 2, (T, 5)); est_ml = X.var(axis=1).mean(); est_ub = X.var(axis=1, ddof=1).mean()
print("averaged over %s samples of size 5: MLE variance %.3f (biased low by a factor (n-1)/n = 0.8), unbiased %.3f, truth 4.000" % (format(T, ","), est_ml, est_ub))
print()
print("== cross-entropy is the negative log-likelihood ==")
logits = r.normal(size=(6, 4)); t = np.array([0, 2, 1, 3, 2, 0]); p = softmax(logits)
nll = -np.log(p[np.arange(6), t]).mean(); onehot = np.eye(4)[t]; ce = -(onehot * np.log(p)).sum(1).mean()
print("mean negative log-likelihood of the true class %.5f; cross-entropy of one-hot labels %.5f" % (nll, ce))
print("a uniform guess over 4 classes has loss ln 4 = %.4f; a model that is 90%% sure and right has loss %.4f, and 90%% sure and wrong has loss %.4f" % (math.log(4), -math.log(0.9), -math.log(0.1 / 3)))
print()
print("== entropy and KL divergence ==")
P = np.array([0.7, 0.2, 0.1]); Q = np.array([0.4, 0.4, 0.2]); kl = lambda a, b: float((a * np.log(a / b)).sum())
print("entropy of a fair coin %.4f nats (ln 2 = %.4f), of a 90/10 coin %.4f" % (entropy(np.array([0.5, 0.5])), math.log(2), entropy(np.array([0.9, 0.1]))))
print("KL(P||Q) = %.4f, KL(Q||P) = %.4f (not symmetric); cross-entropy H(P,Q) = H(P) + KL(P||Q) = %.4f + %.4f = %.4f" % (kl(P, Q), kl(Q, P), entropy(P), kl(P, Q), entropy(P) + kl(P, Q)))
print()
print("== softmax temperature ==")
z = np.array([2.0, 1.0, 0.1])
for T in (0.25, 1.0, 4.0): p = softmax(z / T); print("temperature %-5.2f probabilities %s entropy %.3f" % (T, np.round(p, 3), entropy(p)))`}],
 hood:`13 heads in 50 flips gave a likelihood peak at 0.26 (k/n). The product of 1,000 probabilities near 0.1 underflows to 0.0, which is why we sum logs. Averaged over 100,000 samples of size 5, the divide-by-n variance was 3.206 and the divide-by-(n-1) variance 4.008 (truth 4). The mean negative log-likelihood and the one-hot cross-entropy both came to 1.80041; a model 90% sure and right costs 0.105, 90% sure and wrong 3.401. KL(P||Q) was 0.1838 and KL(Q||P) 0.1920, and cross-entropy equalled entropy plus KL (0.8018 + 0.1838 = 0.9856). Temperature 0.25, 1 and 4 gave entropies of 0.094, 0.847 and 1.080.`,
 run:{cmd:`$ python lab.py dist
== maximum likelihood for a coin and for a Gaussian ==
50 flips of a coin with true p = 0.3: 13 heads; the log-likelihood peaks at p = 0.26 (closed form k/n = 0.26)
likelihood is a product, so use the sum of logs: the product of 50 probabilities near 0.1 is 1.0e-50, which float64 handles, but 1,000 of them underflows to 0.0
Gaussian with true mean 5 and variance 4, n = 8 samples: MLE variance (divide by n) 3.72, unbiased (divide by n-1) 4.26
averaged over 100,000 samples of size 5: MLE variance 3.206 (biased low by a factor (n-1)/n = 0.8), unbiased 4.008, truth 4.000

== cross-entropy is the negative log-likelihood ==
mean negative log-likelihood of the true class 1.80041; cross-entropy of one-hot labels 1.80041
a uniform guess over 4 classes has loss ln 4 = 1.3863; a model that is 90% sure and right has loss 0.1054, and 90% sure and wrong has loss 3.4012

== entropy and KL divergence ==
entropy of a fair coin 0.6931 nats (ln 2 = 0.6931), of a 90/10 coin 0.3251
KL(P||Q) = 0.1838, KL(Q||P) = 0.1920 (not symmetric); cross-entropy H(P,Q) = H(P) + KL(P||Q) = 0.8018 + 0.1838 = 0.9856

== softmax temperature ==
temperature 0.25  probabilities [0.982 0.018 0.   ] entropy 0.094
temperature 1.00  probabilities [0.659 0.242 0.099] entropy 0.847
temperature 4.00  probabilities [0.417 0.324 0.259] entropy 1.080`}},

{title:`Test the coverage of intervals and the cost of many tests`,
 what:`Measure how often the Wald and Wilson 95% intervals cover the truth for rare events, watch the central limit theorem on skewed data, bootstrap a median, and compute and simulate the chance of a false positive across many tests, plus the sample size needed for a 2-point difference. Predict the Wald coverage at a true rate of 2%.`,
 files:[{name:`common.py (wilson)`,lang:`py`,code:`def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return c - h, c + h`},
  {name:`cmds/stats.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(7)
print("== do 95% intervals cover 95% of the time? n = 40 trials, true rate p ==")
T = 20000
print("%-8s %14s %14s" % ("p", "Wald interval", "Wilson interval"))
for p in (0.5, 0.1, 0.05, 0.02):
    k = r.binomial(40, p, T); ph = k / 40; se = np.sqrt(ph * (1 - ph) / 40); wald = ((ph - 1.96 * se <= p) & (p <= ph + 1.96 * se)).mean()
    wil = np.mean([wilson(int(x), 40)[0] <= p <= wilson(int(x), 40)[1] for x in k[:4000]]); print("%-8.2f %13.1f%% %13.1f%%" % (p, 100 * wald, 100 * wil))
print("coverage of the usual Wald interval collapses for rare events; the Wilson interval stays near 95%")
print()
print("== the central limit theorem: means of a skewed variable ==")
print("exponential data have skewness 2; skewness of the mean of n draws (200,000 repetitions):")
for n in (1, 5, 30, 200):
    m = r.exponential(1.0, (200000, n)).mean(1); sk = float(((m - m.mean()) ** 3).mean() / m.std() ** 3); print("  n = %-4d skewness %.2f (theory 2/sqrt(n) = %.2f), sd of the mean %.3f (theory 1/sqrt(n) = %.3f)" % (n, sk, 2 / math.sqrt(n), m.std(), 1 / math.sqrt(n)))
print()
print("== bootstrap interval for a median ==")
x = r.lognormal(0, 1, 60); med = np.median(x); B = np.sort([np.median(r.choice(x, len(x))) for _ in range(5000)])
print("60 skewed observations: sample median %.3f, bootstrap 95%% interval %.3f to %.3f (true median 1.000)" % (med, B[124], B[4874]))
print()
print("== many tests, one 'significant' result ==")
print("%-10s %24s %24s" % ("tests", "P(at least one p < 0.05)", "simulated (all nulls true)"))
for m in (1, 5, 20, 100):
    sim = np.mean((r.random((20000, m)) < 0.05).any(1)); print("%-10d %24.3f %24.3f" % (m, 1 - 0.95 ** m, sim))
print("Bonferroni: with 20 tests use alpha = 0.05 / 20 = 0.0025; P(at least one false positive) = %.3f" % (1 - (1 - 0.0025) ** 20))
print()
print("== how many test examples to see a 2-point accuracy gain? ==")
for p, d in ((0.80, 0.02), (0.90, 0.02), (0.95, 0.02)):
    n = 2 * (1.96 + 0.84) ** 2 * p * (1 - p) / d ** 2; print("accuracy near %.0f%%: about %d examples per model for 80%% power at alpha 0.05 (unpaired); paired comparisons on the same items need fewer" % (100 * p, n))`}],
 hood:`With 40 trials the Wald interval covered 92.2%, 91.6%, 86.7% and 55.4% for true rates 0.5, 0.1, 0.05 and 0.02, against 96.1%, 94.0%, 95.6% and 95.7% for Wilson. The skewness of a mean of exponential draws fell as 2 over the square root of n (2.02, 0.89, 0.37, 0.15 for n = 1, 5, 30, 200). The bootstrap interval for the median of 60 skewed values was 0.721 to 1.668 (sample median 1.194, true 1.000). With 20 independent null tests the chance of at least one p < 0.05 is 0.642 (simulated 0.646); Bonferroni brings it to 0.049. Detecting a 2-point accuracy difference near 90% needs about 3,500 items per model when unpaired.`,
 run:{cmd:`$ python lab.py stats
== do 95% intervals cover 95% of the time? n = 40 trials, true rate p ==
p         Wald interval Wilson interval
0.50              92.2%          96.1%
0.10              91.6%          94.0%
0.05              86.7%          95.6%
0.02              55.4%          95.7%
coverage of the usual Wald interval collapses for rare events; the Wilson interval stays near 95%

== the central limit theorem: means of a skewed variable ==
exponential data have skewness 2; skewness of the mean of n draws (200,000 repetitions):
  n = 1    skewness 2.02 (theory 2/sqrt(n) = 2.00), sd of the mean 0.999 (theory 1/sqrt(n) = 1.000)
  n = 5    skewness 0.89 (theory 2/sqrt(n) = 0.89), sd of the mean 0.445 (theory 1/sqrt(n) = 0.447)
  n = 30   skewness 0.37 (theory 2/sqrt(n) = 0.37), sd of the mean 0.183 (theory 1/sqrt(n) = 0.183)
  n = 200  skewness 0.15 (theory 2/sqrt(n) = 0.14), sd of the mean 0.071 (theory 1/sqrt(n) = 0.071)

== bootstrap interval for a median ==
60 skewed observations: sample median 1.194, bootstrap 95% interval 0.721 to 1.668 (true median 1.000)

== many tests, one 'significant' result ==
tests      P(at least one p < 0.05) simulated (all nulls true)
1                             0.050                    0.052
5                             0.226                    0.225
20                            0.642                    0.646
100                           0.994                    0.995
Bonferroni: with 20 tests use alpha = 0.05 / 20 = 0.0025; P(at least one false positive) = 0.049

== how many test examples to see a 2-point accuracy gain? ==
accuracy near 80%: about 6271 examples per model for 80% power at alpha 0.05 (unpaired); paired comparisons on the same items need fewer
accuracy near 90%: about 3527 examples per model for 80% power at alpha 0.05 (unpaired); paired comparisons on the same items need fewer
accuracy near 95%: about 1862 examples per model for 80% power at alpha 0.05 (unpaired); paired comparisons on the same items need fewer`}},

{title:`Break and repair softmax, variance and sums in floating point`,
 what:`Print the limits of float16, float32 and float64, compute softmax of large logits and the log of a softmax naively and stably, compute the variance of data around 1e9 three ways, and sum ten million small numbers in float32. Predict which textbook formulas fail.`,
 files:[{name:`cmds/numerics.py`,lang:`py`,code:`from common import *
print("== floating point: the facts ==")
for dt in (np.float16, np.float32, np.float64): i = np.finfo(dt); print("%-8s largest %.3e, smallest normal %.2e, machine epsilon %.2e (about %d decimal digits)" % (dt.__name__, i.max, i.tiny, i.eps, int(-math.log10(i.eps))))
print("0.1 + 0.2 == 0.3 is %s (difference %.2e); 1e16 + 1 == 1e16 is %s" % (0.1 + 0.2 == 0.3, 0.1 + 0.2 - 0.3, 1e16 + 1 == 1e16))
print()
print("== softmax overflow ==")
z = np.array([1000.0, 1001.0, 1002.0])
with np.errstate(all="ignore"): naive = np.exp(z) / np.exp(z).sum()
print("logits %s: naive exp(z)/sum(exp(z)) = %s" % (z, naive)); print("subtract the maximum first: %s" % np.round(softmax(z), 4))
with np.errstate(all="ignore"): print("in float16, exp(12) = %s (exp(12) = 162,755 and the largest float16 is 65,504); in float32 it is %.1f" % (np.exp(np.float16(12.0)), np.exp(np.float32(12.0))))
print()
print("== log of softmax: underflow ==")
z = np.array([0.0, -800.0]); p = softmax(z)
with np.errstate(all="ignore"): print("log(softmax(z)) = %s (the second probability is %.1e and underflows to 0)" % (np.log(p), p[1]))
lse = z.max() + np.log(np.exp(z - z.max()).sum()); print("log-softmax computed as z - logsumexp(z) = %s" % (z - lse))
print()
print("== variance: the textbook formula against two-pass and Welford ==")
x = 1e9 + np.random.default_rng(0).normal(0, 1, 100000); true = 1.0
naive = (x ** 2).mean() - x.mean() ** 2; two = ((x - x.mean()) ** 2).mean()
m = 0.0; s = 0.0
for i, v in enumerate(x, 1): d = v - m; m += d / i; s += d * (v - m)
print("data: 100,000 values with mean 1e9 and true variance %.0f" % true)
print("E[x^2] - E[x]^2: %.3f   two-pass: %.4f   Welford streaming: %.4f" % (naive, two, s / len(x)))
print()
print("== summing many small numbers ==")
v = np.full(10_000_000, 0.1, dtype=np.float32); s32 = np.float32(0)
print("sum of ten million 0.1s: float32 pairwise (np.sum) %.1f, float64 %.1f, exact 1000000.0" % (v.sum(), v.astype(np.float64).sum()))
big = np.float32(16777216.0); print("float32 cannot count past 2^24 one at a time: 16777216 + 1 = %.0f" % (big + np.float32(1)))
print()
print("== log(1 + x) for tiny x ==")
for x in (1e-5, 1e-10, 1e-16): print("x = %.0e: log(1 + x) = %.6e, log1p(x) = %.6e" % (x, np.log(1 + x), np.log1p(x)))`}],
 hood:`float16 reaches only 65,504 and carries about 3 digits, float32 about 6 and float64 about 15. The naive softmax of logits 1000, 1001, 1002 returns NaN; subtracting the maximum gives 0.09, 0.2447, 0.6652. The log of a softmax with logits 0 and -800 is -inf computed directly and -800 with log-sum-exp. For 100,000 values near 1e9 the formula E[x^2] - E[x]^2 gave 384.0 and the two-pass and Welford methods 1.0003 (true 1). float32 cannot add 1 to 16,777,216, and log(1 + 1e-16) is 0 while log1p gives 1e-16.`,
 run:{cmd:`$ python lab.py numerics
== floating point: the facts ==
float16  largest 6.550e+04, smallest normal 6.10e-05, machine epsilon 9.77e-04 (about 3 decimal digits)
float32  largest 3.403e+38, smallest normal 1.18e-38, machine epsilon 1.19e-07 (about 6 decimal digits)
float64  largest 1.798e+308, smallest normal 2.23e-308, machine epsilon 2.22e-16 (about 15 decimal digits)
0.1 + 0.2 == 0.3 is False (difference 5.55e-17); 1e16 + 1 == 1e16 is True

== softmax overflow ==
logits [1000. 1001. 1002.]: naive exp(z)/sum(exp(z)) = [nan nan nan]
subtract the maximum first: [0.09   0.2447 0.6652]
in float16, exp(12) = inf (exp(12) = 162,755 and the largest float16 is 65,504); in float32 it is 162754.8

== log of softmax: underflow ==
log(softmax(z)) = [  0. -inf] (the second probability is 0.0e+00 and underflows to 0)
log-softmax computed as z - logsumexp(z) = [   0. -800.]

== variance: the textbook formula against two-pass and Welford ==
data: 100,000 values with mean 1e9 and true variance 1
E[x^2] - E[x]^2: 384.000   two-pass: 1.0003   Welford streaming: 1.0003

== summing many small numbers ==
sum of ten million 0.1s: float32 pairwise (np.sum) 1000000.1, float64 1000000.0, exact 1000000.0
float32 cannot count past 2^24 one at a time: 16777216 + 1 = 16777216

== log(1 + x) for tiny x ==
x = 1e-05: log(1 + x) = 9.999950e-06, log1p(x) = 9.999950e-06
x = 1e-10: log(1 + x) = 1.000000e-10, log1p(x) = 1.000000e-10
x = 1e-16: log(1 + x) = 0.000000e+00, log1p(x) = 1.000000e-16`}},

{title:`Put it together: why attention divides by the square root of d`,
 what:`Build batched attention scores with a causal mask and check the shapes, measure the standard deviation of query-key dot products against the dimension, compare the largest attention weight with and without the 1/sqrt(d) factor, and measure the norm of the softmax Jacobian in both cases. Predict the largest weight at d = 1,024 without scaling.`,
 files:[{name:`cmds/attention.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(8)
print("== shapes of attention: (B, T, d) ==")
B, T, d = 2, 5, 8; Q, K, V = r.normal(size=(B, T, d)), r.normal(size=(B, T, d)), r.normal(size=(B, T, d))
S = Q @ K.transpose(0, 2, 1); mask = np.triu(np.ones((T, T), bool), 1); S2 = np.where(mask, -np.inf, S / math.sqrt(d)); A = softmax(S2); out = A @ V
print("Q, K, V %s -> scores %s -> weights %s (rows sum to %.1f) -> output %s" % (Q.shape, S.shape, A.shape, A.sum(-1)[0, 0], out.shape))
print("with the causal mask the weight a token gives to later tokens: %.1f" % A[0][mask].max())
print()
print("== why divide by sqrt(d)? ==")
print("a dot product of two vectors with unit-variance entries has variance d. With d = 64 the scores have sd 8, and softmax is nearly one-hot")
print("%-6s %20s %20s %26s" % ("d", "sd of q.k", "sd of q.k / sqrt(d)", "mean largest weight (T=16): unscaled | scaled"))
for d in (4, 16, 64, 256, 1024):
    q = r.normal(size=(4000, d)); k = r.normal(size=(4000, 16, d)); s = np.einsum("nd,ntd->nt", q, k)
    big = softmax(s).max(1).mean(); small = softmax(s / math.sqrt(d)).max(1).mean(); print("%-6d %20.2f %20.2f %17.3f | %.3f" % (d, s.std(), (s / math.sqrt(d)).std(), big, small))
print("uniform attention over 16 tokens would give a largest weight of %.3f; unscaled scores approach 1.0 as d grows" % (1 / 16))
print()
print("== gradients through a saturated softmax (mean over 2,000 random queries and 16 keys each) ==")
for d in (4, 64, 1024):
    for scaled in (False, True):
        mx, jn = [], []
        for _ in range(2000):
            q = r.normal(size=d); k = r.normal(size=(16, d)); s_ = k @ q / (math.sqrt(d) if scaled else 1.0); p = softmax(s_); J = np.diag(p) - np.outer(p, p); mx.append(p.max()); jn.append(np.linalg.norm(J))
        print("d = %-5d %-9s mean largest weight %.3f, mean norm of the softmax Jacobian %.4f" % (d, "scaled" if scaled else "unscaled", np.mean(mx), np.mean(jn)))
print("a saturated softmax passes almost no gradient back, which stalls training; scaling keeps it healthy")`}],
 hood:`Q, K and V of shape (2, 5, 8) give scores and weights of shape (2, 5, 5), rows summing to 1, with exactly 0 weight on later tokens under the causal mask. The standard deviation of q.k was 2.00, 4.00, 8.04, 16.02 and 31.94 for d = 4, 16, 64, 256 and 1,024 (the square root of d). The mean largest of 16 weights was 0.422, 0.687, 0.845, 0.924 and 0.960 unscaled and 0.234 to 0.249 scaled. The mean norm of the softmax Jacobian fell from 0.3257 at d = 4 to 0.0533 at d = 1,024 unscaled and stayed near 0.30 when scaled: a saturated softmax passes almost no gradient.`,
 run:{cmd:`$ python lab.py attention
== shapes of attention: (B, T, d) ==
Q, K, V (2, 5, 8) -> scores (2, 5, 5) -> weights (2, 5, 5) (rows sum to 1.0) -> output (2, 5, 8)
with the causal mask the weight a token gives to later tokens: 0.0

== why divide by sqrt(d)? ==
a dot product of two vectors with unit-variance entries has variance d. With d = 64 the scores have sd 8, and softmax is nearly one-hot
d                 sd of q.k  sd of q.k / sqrt(d) mean largest weight (T=16): unscaled | scaled
4                      2.00                 1.00             0.422 | 0.234
16                     4.00                 1.00             0.687 | 0.242
64                     8.04                 1.00             0.845 | 0.247
256                   16.02                 1.00             0.924 | 0.249
1024                  31.94                 1.00             0.960 | 0.244
uniform attention over 16 tokens would give a largest weight of 0.062; unscaled scores approach 1.0 as d grows

== gradients through a saturated softmax (mean over 2,000 random queries and 16 keys each) ==
d = 4     unscaled  mean largest weight 0.414, mean norm of the softmax Jacobian 0.3257
d = 4     scaled    mean largest weight 0.235, mean norm of the softmax Jacobian 0.2963
d = 64    unscaled  mean largest weight 0.847, mean norm of the softmax Jacobian 0.1727
d = 64    scaled    mean largest weight 0.245, mean norm of the softmax Jacobian 0.3046
d = 1024  unscaled  mean largest weight 0.960, mean norm of the softmax Jacobian 0.0533
d = 1024  scaled    mean largest weight 0.246, mean norm of the softmax Jacobian 0.3049
a saturated softmax passes almost no gradient back, which stalls training; scaling keeps it healthy`}},

{title:`Constrain an optimisation: convexity, Lagrange multipliers and ridge`,
 what:`Run the chord test for convexity, start gradient descent from four points on a convex and a non-convex function, solve an equality-constrained problem through its stationarity system, check an active and an inactive inequality constraint and compare ridge regression with a norm-constrained fit. Predict how many minima each function has and what the multiplier is when the constraint is inactive.`,
 files:[{name:`cmds/constrained.py`,lang:`py`,code:`from common import *
rng = np.random.default_rng(4)
print("== convexity: the chord test f(t a + (1-t) b) <= t f(a) + (1-t) f(b)")
def chord_violations(f, n=20000):
    a, b, t = rng.uniform(-3, 3, n), rng.uniform(-3, 3, n), rng.uniform(0, 1, n)
    return int((f(t * a + (1 - t) * b) > t * f(a) + (1 - t) * f(b) + 1e-12).sum()), n
for name, f in [("x^2", lambda x: x ** 2), ("|x|", np.abs), ("x^4 - 3x^2 + x", lambda x: x ** 4 - 3 * x ** 2 + x)]:
    v, n = chord_violations(f); print(f"  {name:16s} chord violations {v:5d} of {n}  -> {'convex' if v == 0 else 'not convex'}")
print("== gradient descent from several starts: one minimum for convex, several for non-convex")
g = lambda x: 4 * x ** 3 - 6 * x + 1
for x0 in (-2.0, -0.2, 0.2, 2.0):
    x = x0
    for _ in range(2000): x -= 0.01 * g(x)
    print(f"  start {x0:5.1f} -> x = {x:7.4f}, f = {x ** 4 - 3 * x ** 2 + x:7.4f}")
print("== equality constraint: minimise x^2 + y^2 subject to x + y = 1")
# Lagrangian L = x^2 + y^2 + lam (x + y - 1): grad = 0 gives 2x + lam = 0, 2y + lam = 0, x + y = 1
A = np.array([[2, 0, 1], [0, 2, 1], [1, 1, 0.0]]); sol = np.linalg.solve(A, np.array([0, 0, 1.0]))
print("  solving the stationarity system:", dict(zip(["x", "y", "lambda"], sol.round(4).tolist())), "| objective", round(float(sol[0] ** 2 + sol[1] ** 2), 4))
print("  gradient of f is (2x, 2y) =", (2 * sol[:2]).round(3).tolist(), "= -lambda times the constraint gradient (1, 1) =", (-sol[2] * np.ones(2)).round(3).tolist())
print("== inequality constraint x <= c on f(x) = (x - 2)^2: active or inactive?")
for c in (1.0, 3.0):
    xs = min(2.0, c); lam = max(0.0, -2 * (xs - 2)) if xs == c else 0.0
    print(f"  c = {c}: solution x = {xs} (constraint {'active' if xs == c else 'inactive'}), multiplier = {lam:.1f}")
print("== ridge regression is a constrained problem: minimise squared error subject to |w|^2 <= r^2")
X = rng.normal(size=(60, 5)); w_true = np.array([3.0, -2.0, 0.5, 0.0, 1.0]); y = X @ w_true + rng.normal(size=60)
w_ols = np.linalg.solve(X.T @ X, X.T @ y); print("  unconstrained least squares |w| =", round(float(np.linalg.norm(w_ols)), 4))
for lam in (1.0, 20.0, 200.0):
    w_r = np.linalg.solve(X.T @ X + lam * np.eye(5), X.T @ y); r = np.linalg.norm(w_r)
    w = np.zeros(5)
    for _ in range(20000):                       # projected gradient descent onto the ball of radius r
        w = w - 1e-3 * (X.T @ (X @ w - y))
        n = np.linalg.norm(w)
        if n > r: w = w * (r / n)
    print(f"  lambda {lam:6.1f}: ridge |w| = {r:.4f} | constrained solution with radius {r:.4f} differs by {np.abs(w - w_r).max():.1e}")`}],
 hood:`x^2 and |x| had 0 chord violations in 20,000 trials while x^4 - 3x^2 + x had 4,133, and descent from four starts reached two different minima (f = -3.5139 and -1.0702). Minimising x^2 + y^2 on x + y = 1 gave x = y = 0.5 with objective 0.5, and the gradient (1, 1) was parallel to the constraint gradient. For (x - 2)^2 with x <= 1 the constraint was active with multiplier 2.0, and with x <= 3 it was inactive with multiplier 0. Ridge solutions with lambda 1, 20 and 200 (|w| 3.6962, 2.7238, 0.7990) matched a norm-constrained fit of the same radius to within 1e-15.`,
 run:{cmd:`$ python lab.py constrained
== convexity: the chord test f(t a + (1-t) b) <= t f(a) + (1-t) f(b)
  x^2              chord violations     0 of 20000  -> convex
  |x|              chord violations     0 of 20000  -> convex
  x^4 - 3x^2 + x   chord violations  4133 of 20000  -> not convex
== gradient descent from several starts: one minimum for convex, several for non-convex
  start  -2.0 -> x = -1.3008, f = -3.5139
  start  -0.2 -> x = -1.3008, f = -3.5139
  start   0.2 -> x =  1.1309, f = -1.0702
  start   2.0 -> x =  1.1309, f = -1.0702
== equality constraint: minimise x^2 + y^2 subject to x + y = 1
  solving the stationarity system: {'x': 0.5, 'y': 0.5, 'lambda': -1.0} | objective 0.5
  gradient of f is (2x, 2y) = [1.0, 1.0] = -lambda times the constraint gradient (1, 1) = [1.0, 1.0]
== inequality constraint x <= c on f(x) = (x - 2)^2: active or inactive?
  c = 1.0: solution x = 1.0 (constraint active), multiplier = 2.0
  c = 3.0: solution x = 2.0 (constraint inactive), multiplier = 0.0
== ridge regression is a constrained problem: minimise squared error subject to |w|^2 <= r^2
  unconstrained least squares |w| = 3.7683
  lambda    1.0: ridge |w| = 3.6962 | constrained solution with radius 3.6962 differs by 1.3e-15
  lambda   20.0: ridge |w| = 2.7238 | constrained solution with radius 2.7238 differs by 6.7e-16
  lambda  200.0: ridge |w| = 0.7990 | constrained solution with radius 0.7990 differs by 1.1e-16`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'mathai-q-01',short:`Dot vs cosine`,q:`A query points at (1, 1). A long document at (9, -2) has dot product 7.00 and a short document at (0.5, 0.5) has dot product 1.00. Which is closer in direction?`,
 opts:["The short one: its cosine is 1.000 and the long one's is 0.537","The long one, since its dot product is larger and larger means closer","They are equally close, because both have a positive dot product","Neither, because documents of different lengths cannot be compared"],ans:0,
 exp:`The dot product multiplies in the lengths; the cosine removes them and keeps direction. Normalise embeddings (or use cosine) unless length is meant to carry information.`},
{id:'mathai-q-02',short:`Random cosines`,q:`In 10,000 dimensions the cosine between two random vectors has a standard deviation of about 0.010. What does this say?`,
 opts:["Random vectors are almost parallel, so every pair of them looks nearly identical in direction","Random vectors are almost orthogonal in high dimensions, with spread near 1/sqrt(d)","The cosine is broken, since it should always be exactly 0 or 1","The vectors have shrunk, because high dimensions reduce their length"],ans:1,
 exp:`Spread falls as 1/sqrt(d): 0.710 at d = 2, 0.099 at d = 100, 0.010 at d = 10,000. Distances concentrate as well, so a similarity threshold must be calibrated in the space you use.`},
{id:'mathai-q-03',short:`Rank`,q:`A 100 x 80 matrix equals a (100 x 3) times a (3 x 80) matrix. What is its rank, and why does it matter?`,
 opts:["80, as the rank is always the smaller dimension of the matrix","Rank 240, since the two factors have 240 columns and rows together in total","Rank at most 3, so it can be stored with 540 numbers instead of 8,000","It has no rank, because a product of matrices has none"],ans:2,
 exp:`A product through a 3-dimensional bottleneck has rank at most 3. That is why factorisations, embeddings and low-rank adapters save parameters when the underlying effect is low rank.`},
{id:'mathai-q-04',short:`Condition number`,q:`The condition number of a matrix is 1e13. About how many correct digits can you expect to lose when solving with it?`,
 opts:["Only the last digit, because the computer rounds the answers up","None: a condition number only matters for matrices with a zero determinant","Exactly 1e13 digits, since the number is the count of lost digits","Around 13 digits, leaving about 3 in float64 and none in float32"],ans:3,
 exp:`You lose about log10(cond) digits. The lab's n = 10 Hilbert matrix (1.6e13) gave a float64 error of 3.8e-04, and float32 results were already wrong at n = 8.`},
{id:'mathai-q-05',short:`Normal equations`,q:`Why are the normal equations (A^T A) w = A^T y a poor way to solve a hard least-squares problem?`,
 opts:["They square the condition number, so errors are far larger than with QR or SVD","They give a different answer in exact arithmetic, because they are an approximation","They need more memory than any other method, so large problems fail","They only work when the number of rows equals the number of columns"],ans:0,
 exp:`cond(A^T A) = cond(A)^2: 1.18e8 became 1.32e16, and the coefficient error was 0.12 against about 1e-9 for QR and SVD solvers.`},
{id:'mathai-q-06',short:`Singular values`,q:`A matrix has singular values 222, 217, 194, 183, 178 and then about 13, 13, 12 ... What do they suggest?`,
 opts:["The matrix is full rank, so no compression is possible without loss","About five directions carry the signal and the rest is noise, so keep rank 5","The first singular value is the only one that matters, so keep one","The singular values are errors in the computation, so they should simply be ignored"],ans:1,
 exp:`A sharp drop marks the signal rank; the plateau is noise. Rank 5 kept 95.5% of the energy with 5% of the parameters, and the Eckart-Young theorem makes the truncation the best rank-5 approximation.`},
{id:'mathai-q-07',short:`Softmax gradient`,q:`For softmax followed by cross-entropy, what is the gradient with respect to the logits?`,
 opts:["The logits themselves, because the loss is linear in them","The label minus the logits, divided by the number of classes","The predicted probabilities minus the one-hot label","Zero, because softmax outputs always sum to one"],ans:2,
 exp:`The chain rule collapses to p - y; the lab's analytic and numeric gradients agreed to 3.0e-10. A large wrong-class probability pushes that logit down in proportion.`},
{id:'mathai-q-08',short:`Step size`,q:`A central-difference gradient check gives errors 2.9e-11 at h = 1e-5 and 1.9e-02 at h = 1e-14. Why does the tiny step fail?`,
 opts:["The smaller the step the larger the truncation error, so 1e-14 is far too small to use","The central difference cannot use steps below 1e-10 by definition","The function has no derivative at that point, so the check has to fail","Rounding error dominates: the two function values nearly agree, so digits are lost"],ans:3,
 exp:`Truncation error falls with h while rounding error grows as h shrinks; around 1e-5 to 1e-6 is the sweet spot in float64.`},
{id:'mathai-q-09',short:`Bug found`,q:`A hand-written backward pass differs from the numeric gradient by 0.33 relative error. What does that mean?`,
 opts:["A bug (a wrong factor or term): correct code agreed to about 5e-08 in the lab","Normal behaviour, because numeric gradients are always rough","The learning rate is too large, so the gradients are too small","The network has too many layers, so the numeric gradient is unreliable for such a model"],ans:0,
 exp:`A correct implementation agreed to 5.5e-08; the version with one wrong factor disagreed by 0.33. Check a handful of parameters with central differences.`},
{id:'mathai-q-10',short:`Stability limit`,q:`The largest curvature of a quadratic is 100. What is the largest stable gradient-descent step?`,
 opts:["1.0, because it is the usual maximum learning rate for any problem of this kind","0.02 (2 divided by 100); slightly above it the iteration diverges","0.5, since it is half of the largest possible step","There is no limit, because descent always goes downhill"],ans:1,
 exp:`The limit is 2/L: a step of 0.0199 converged in 1,375 steps and 0.0201 diverged after 2,777 steps.`},
{id:'mathai-q-11',short:`Ill-conditioning`,q:`With the best fixed step, plain gradient descent took 71, 709 and 7,082 iterations for condition numbers 10, 100 and 1,000. What is the scaling?`,
 opts:["Independent of the condition number, because the step is optimal","Roughly the square root of the condition number","Roughly proportional to the condition number","Roughly the logarithm of the condition number"],ans:2,
 exp:`Iterations grow in proportion to kappa. Standardising features, preconditioning and adaptive methods (Adam took 189 on this problem whatever kappa) attack that.`},
{id:'mathai-q-12',short:`Adam`,q:`Adam solved the badly scaled quadratic in 189 iterations whatever the condition number. Why?`,
 opts:["It uses second derivatives, so it solves every quadratic in a single step","It converges faster because its learning rate is always larger","It ignores the gradient and moves by a fixed amount each step","It rescales each coordinate by a running average of squared gradients"],ans:3,
 exp:`Per-parameter scaling helps with axis-aligned scale differences; it would not fix a rotated, correlated ill-conditioning in the same way. Always compare optimisers at tuned rates.`},
{id:'mathai-q-13',short:`Batch size`,q:`Five epochs at one learning rate gave a loss of 0.398 with batch size 1, 0.411 with 32 and 0.667 with the full batch. Why?`,
 opts:["The full batch made only 5 updates in total, so it was far from converged","The full batch has noisier gradients, which hurts training","Batch size 1 always gives the best model, whatever else changes","The data was shuffled for the large batches only, which badly hurt their results"],ans:0,
 exp:`Compare optimisers by the number of updates and the tuned rate, not only by epochs: the full batch made one update per epoch. Larger batches usually want larger rates.`},
{id:'mathai-q-14',short:`Base rate`,q:`A test with 95% sensitivity and a 5% false-positive rate is positive for someone in a population where 1% have the disease. What is the chance they are sick?`,
 opts:["95%, since that is the sensitivity of the test that the person has taken","About 16%: most positives come from the large healthy group","About 5%, which is the false-positive rate of the test","50%, since the person is either sick or healthy"],ans:1,
 exp:`P(sick | positive) = 0.0095 / 0.0590 = 0.161. A second independent positive lifts it to 0.785. Always bring in the base rate.`},
{id:'mathai-q-15',short:`Monte Carlo`,q:`A Monte Carlo estimate has an error of 0.01 with 10,000 samples. How many samples give an error of 0.001?`,
 opts:["20,000, since the error is inversely proportional to the samples","100,000, one tenth of the error needs ten times the samples","1,000,000, because the error falls as 1 over the square root of n","10,000,000, since each extra digit of accuracy costs a factor of 1,000"],ans:2,
 exp:`Error scales as 1/sqrt(n): a tenfold smaller error needs a hundredfold more samples (0.017 at 10,000 and 0.0014 at 1,000,000 in the lab). The same law sizes a test set.`},
{id:'mathai-q-16',short:`Cross-entropy`,q:`How is the cross-entropy loss with one-hot labels related to likelihood?`,
 opts:["It is the likelihood itself, so lower is better in the same way","It is the entropy of the labels alone, which does not depend on the model","It is the mean squared error between the predicted probabilities and the labels","It is the negative log-likelihood of the true class, averaged over examples"],ans:3,
 exp:`Both came to 1.80041 in the lab. A confident wrong prediction (90% on another class) costs 3.40 against 0.105 for a confident right one.`},
{id:'mathai-q-17',short:`Variance bias`,q:`Why does the maximum-likelihood variance (divide by n) average 0.8 of the truth for samples of size 5?`,
 opts:["The sample mean is fitted to the same data, so deviations are too small by (n-1)/n","The Gaussian assumption is wrong for such small samples, so that the estimate is biased","Random number generators are biased, so small samples always come out low","Five values are too few to compute any variance at all"],ans:0,
 exp:`Deviations are measured from the sample mean, which sits closer to the data than the true mean. Dividing by n-1 removed the bias (4.008 against 4).`},
{id:'mathai-q-18',short:`Interval coverage`,q:`With 40 trials and a true rate of 2%, the Wald 95% interval covers the truth 55.4% of the time. What do you use instead?`,
 opts:["The same interval with 3 standard errors instead of 1.96, which would be wider","A Wilson interval (95.7% coverage) or a bootstrap, which suit rare events","A smaller confidence level, so the intervals are narrower","No interval at all, since rare events cannot be measured"],ans:1,
 exp:`The normal approximation fails when the expected count is small (zero successes gave [0, 0] in 44% of runs). Wilson intervals stayed near 95% in every case.`},
{id:'mathai-q-19',short:`Many tests`,q:`You run 20 independent experiments on pure noise and report any with p < 0.05. How likely is at least one hit?`,
 opts:["5%, because each test has a 5% error rate","100%, since 20 tests always give a significant result","About 64%: 1 - 0.95^20","1%, since the tests are independent of each other"],ans:2,
 exp:`The chance of at least one false positive grows with the number of tests; Bonferroni (alpha / 20 = 0.0025) restores about 5% overall. Declare the tests in advance.`},
{id:'mathai-q-20',short:`Attention scale`,q:`Why does attention divide the query-key scores by the square root of d?`,
 opts:["To make the output shorter, which also saves a great deal of memory on long inputs of text","Because the keys are normalised, and the division restores their length","To make the scores positive, so that the softmax can be applied","Score spread grows with the square root of d, and an unscaled softmax saturates"],ans:3,
 exp:`The standard deviation of q.k was 2.00 at d = 4 and 31.94 at d = 1,024; the mean largest weight was 0.960 unscaled against 0.246 scaled, and the softmax Jacobian norm fell from 0.326 to 0.053 unscaled.`},
{id:'mathai-q-21',short:`Active constraint`,q:`Minimise (x - 2)^2 subject to x <= 1. What are the solution and its multiplier?`,
 opts:["x = 1 with multiplier 2.0: the constraint is active", "x = 2 with multiplier 0, since the minimum is allowed", "x = 1 with multiplier 0, since the optimum is on the boundary", "x = 2 with multiplier 2.0, since the constraint is binding"],ans:1,
 exp:`The unconstrained minimum x = 2 violates the constraint, so the optimum sits on x = 1 with a positive multiplier (2.0 in the lab); with x <= 3 it was inactive with multiplier 0.`},
{id:'mathai-q-22',short:`Ridge as a constraint`,q:`What is the relationship between ridge regression and a norm-constrained least-squares fit?`,
 opts:["They are unrelated: one penalises, the other filters data", "Each lambda matches some radius, same solution", "Ridge always gives a larger norm than the constrained fit", "The constrained fit needs more data than ridge does"],ans:1,
 exp:`In the lab, ridge solutions at lambda 1, 20 and 200 matched constrained fits with the same radius to within 1e-15.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'mathai-d-01',title:`Retrieval returns the longest documents`,
 symptom:`query (1, 1)
short document (0.5, 0.5):  dot 1.00, cosine 1.000
long document (9, -2):      dot 7.00, cosine 0.537
The top results are always the long, off-topic documents.`,
 file:`search.py`,lang:`py`,code:`scores = doc_vectors @ query_vector          # look here: raw dot product, vectors not normalised`,
 opts:["The dot product includes the vector lengths; normalise or use cosine","The embedding model is broken, so the vectors must be retrained from the start","The index is out of date, so the documents must be added again","Long documents are always more relevant, so the ranking is right"],ans:0,
 exp:`With unit-length vectors the dot product equals the cosine. Decide on purpose whether length should count.`},
{id:'mathai-d-02',title:`Nearest-neighbour search returns arbitrary neighbours`,
 symptom:`1,000 random points, one query:
dim 10:     farthest / nearest distance ratio 4.158
dim 1,000:  1.139
dim 10,000: 1.044
The retrieved neighbours change from run to run and look unrelated.`,
 file:`knn.py`,lang:`py`,code:`dist = np.linalg.norm(X - q, axis=1)        # look here: 10,000 raw features, no reduction or learned embedding`,
 opts:["The query vector is too short, so the distance has no meaning","Distances concentrate in high dimensions: reduce dimension or use a learned embedding","The metric is Euclidean, and any other kind of metric would give distinct, usable results","The data must be sorted by label first, so that neighbours are found"],ans:1,
 exp:`In high dimensions nearest and farthest points are almost equally far away for unstructured data; real structure (embeddings, reduced features) restores the contrast.`},
{id:'mathai-d-03',title:`The least-squares fit returns nonsense coefficients`,
 symptom:`degree-11 polynomial, 40 points: cond(A) = 1.2e+08, cond(A^T A) = 1.3e+16
coefficient error: normal equations 7.3e-02, np.linalg.lstsq 3.2e-09
The residual of the normal-equations fit looks acceptable.`,
 file:`fit.py`,lang:`py`,code:`w = np.linalg.solve(A.T @ A, A.T @ y)        # look here: squares the condition number`,
 opts:["The data has too many points, so the solver runs out of precision on them","The polynomial degree is too low, so the fit cannot be accurate","The solver is numerically unstable here; use lstsq (SVD) or QR instead","The matrix is singular, so no solution exists for the data"],ans:2,
 exp:`A residual can look fine while coefficients are badly wrong when the problem is ill-conditioned. Use stable solvers and watch the condition number.`},
{id:'mathai-d-04',title:`The gradient check fails after the step was reduced`,
 symptom:`central difference, h = 1e-05: error 2.9e-11
central difference, h = 1e-14: error 1.9e-02
The developer shrank the step to "be more accurate".`,
 file:`gradcheck.py`,lang:`py`,code:`eps = 1e-14        # look here: far below the useful range for float64`,
 opts:["The function is not differentiable, so the check can only fail","The check needs float32, because it has fewer digits and so less noise","The step should be even smaller, since the error rises as h gets larger and larger","The step is so small that rounding error swamps the difference; use about 1e-5"],ans:3,
 exp:`Finite differences balance truncation against rounding. In float64 a step near 1e-5 or 1e-6 with central differences is a good default.`},
{id:'mathai-d-05',title:`The loss explodes after a "small" learning-rate increase`,
 symptom:`curvature eigenvalues 1 and 100 (stability limit 2/100 = 0.0200)
lr 0.0199: converges (|x| = 1.5e-22 after 5,000 steps)
lr 0.0201: diverged after 2,777 steps; lr 0.05: diverged after 20`,
 file:`config.yaml`,lang:`yaml`,code:`optimizer: {lr: 0.0201}        # look here: just above 2 / largest curvature`,
 opts:["The step is above 2 over the largest curvature, so each step overshoots","The data was corrupted during the run, so the loss exploded","The batch is too small, so the gradient is too noisy for the run to converge","The loss function has a bug, so its curvature is infinite"],ans:0,
 exp:`Above 2/L the error grows each step. Find the largest stable rate with a log-scale sweep, then back off, and standardise inputs to reduce L.`},
{id:'mathai-d-06',title:`Training is slow only on the raw features`,
 symptom:`condition number 1:    1 iteration
condition number 10:   71 iterations
condition number 100:  709 iterations
condition number 1,000: 7,082 iterations (best fixed step)`,
 file:`prep.py`,lang:`py`,code:`X_train = raw_features        # look here: columns on very different scales, so a large condition number`,
 opts:["The model is too large, so training will always be slow whatever else is changed here","Iterations grow with the condition number; standardise or use an adaptive optimiser","The learning rate is too small, so a larger one would fix it","The loss is not convex, so gradient descent cannot work"],ans:1,
 exp:`Convergence of plain descent scales with kappa. Scaling inputs removes most of it; Adam took 189 steps whatever kappa on this diagonal problem.`},
{id:'mathai-d-07',title:`"The test is 95% accurate" and a panic`,
 symptom:`prevalence 1%, sensitivity 95%, false-positive rate 5%
P(disease | positive) = 0.161
A clinic told 1,000 patients with a positive result that they were "95% likely" to be ill.`,
 file:`message.py`,lang:`py`,code:`print("positive result: %d%% chance you have it" % (100 * sensitivity))        # look here: sensitivity read as a posterior`,
 opts:["The sensitivity was entered wrongly, so the test needs to be fully recalibrated before use","The false-positive rate should be zero, so the test is broken","Sensitivity is P(positive | disease), not P(disease | positive); the posterior is 16%","Positive results should be ignored, since a test cannot be trusted"],ans:2,
 exp:`Bayes' rule needs the prevalence. The same arithmetic governs every rare-event classifier: precision depends on the base rate.`},
{id:'mathai-d-08',title:`A 95% interval that is wrong half of the time`,
 symptom:`true rate 2%, 40 trials, 20,000 simulated experiments:
Wald interval covers the truth 55.9% of the time
zero successes (44.0% of runs) give the interval [0, 0]`,
 file:`report.py`,lang:`py`,code:`lo, hi = p_hat - 1.96 * se, p_hat + 1.96 * se        # look here: normal approximation for a rare event`,
 opts:["The sample is too large, so the standard error is far too small","The random number generator is biased, so that it produces too few successes overall","The confidence level should be 99%, which fixes the coverage","The normal approximation fails for rare events at small n; use Wilson or bootstrap"],ans:3,
 exp:`The Wald interval needs enough expected successes. Wilson intervals stayed near 95% (95.7% here).`},
{id:'mathai-d-09',title:`Softmax returns NaN for large logits`,
 symptom:`logits [1000, 1001, 1002]
naive exp(z) / sum(exp(z)): [nan nan nan]
shifted by the maximum: [0.09, 0.2447, 0.6652]
The training loss turns to NaN on the first large batch.`,
 file:`model.py`,lang:`py`,code:`p = np.exp(z) / np.exp(z).sum()        # look here: exp overflows to inf, inf / inf is NaN`,
 opts:["exp overflows; subtract the maximum (or use log-softmax) before exponentiating","The learning rate is too high, so the logits became huge and the loss then followed","The softmax is not defined for more than two classes at a time","The input data contains NaN values, so the whole batch fails"],ans:0,
 exp:`Softmax is unchanged by subtracting a constant, so subtract the maximum. Use log-sum-exp for log-probabilities, and look for the first NaN rather than the last.`},
{id:'mathai-d-10',title:`Twenty experiments, and one "significant" result`,
 symptom:`20 variants tested at p < 0.05, none of them real
P(at least one false positive) = 1 - 0.95^20 = 0.642 (simulated 0.637)
The team shipped the variant with p = 0.03.`,
 file:`analysis.py`,lang:`py`,code:`winner = min(variants, key=lambda v: v.p_value)        # look here: the minimum over twenty tests`,
 opts:["The p-value was wrong, and the test should use a smaller sample","Small p-values are expected by chance among many tests; correct or replicate on new data","The experiments were not independent, so the significance is in doubt","p = 0.03 is far below 0.05, which is conclusive evidence in favour of the chosen variant"],ans:1,
 exp:`Choosing the best of many tests inflates false positives: Bonferroni's level of 0.0025 would reject this one. Pre-register the tests or replicate the winner.`}
];
