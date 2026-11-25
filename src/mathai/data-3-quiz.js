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
