// Builds data-2-steps.js from the lab code and its recorded output (src/labs/mathai).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'mathai');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'vectors|matrices|svd|gradients|optim|prob|dist|stats|numerics|attention|debug|constrained';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const common = rd('common.py');
const steps = [
 { title: 'Compare vectors by dot product and cosine, and watch high dimensions',
   what: 'Compute dot products, norms and cosines of small vectors, rank four documents against a query both ways, and measure how the cosine between random vectors and the spread of distances change with dimension. Predict which document each ranking puts first, and the standard deviation of the cosine in 100 dimensions.',
   files: [f('common.py (cosine, softmax, entropy)', common), cmdf('vectors')],
   hood: 'By dot product the "long, similar direction" document scored 8.00 and a "long, wrong direction" one 7.00 (cosine 0.537), while the short document in exactly the query\'s direction scored 1.00; by cosine the two same-direction documents tie at 1.000. For random vectors the cosine has a standard deviation of 0.710 in 2 dimensions, 0.099 in 100 and 0.010 in 10,000 (1 over the square root of the dimension), and the relative gap between the farthest and nearest of 1,000 points falls from 39.5 to 0.568 to 0.038.',
   run: { cmd: run('vectors') } },
 { title: 'Check shapes and rank, and see conditioning destroy a solve',
   what: 'Multiply matrices with compatible and incompatible shapes, build a low-rank matrix as a product of thin factors, solve a Hilbert-matrix system in float64 and float32, and fit a degree-11 polynomial by the normal equations, QR and an SVD-based solver. Predict how many digits are lost as the condition number grows.',
   files: [cmdf('matrices')],
   hood: 'B @ A fails with a shape error because the inner dimensions differ. A 100 x 80 matrix built from a 100 x 3 and a 3 x 80 factor has rank 3 and needs 540 numbers against 8,000 (7%). For the Hilbert matrix the condition number grew from 1.55e4 at n = 4 to 1.72e16 at n = 12, and the relative error of the float64 solution from 3.1e-14 to 0.10; in float32 the error was already 12.9 at n = 8. For the polynomial fit, cond(A) was 1.18e8 and cond(A^T A) 1.32e16, with coefficient errors of 0.12 for the normal equations and 1.7e-09 for QR.',
   run: { cmd: run('matrices') } },
 { title: 'Decompose a matrix with the SVD and truncate it',
   what: 'Build a 200 x 200 matrix from 5 real directions plus noise, inspect its singular values, reconstruct it from the top k, run the power method from scratch against the library, and approximate a nearly low-rank weight update. Predict the rank at which the error stops falling.',
   files: [cmdf('svd')],
   hood: 'The top five singular values (222.7, 217.6, 194.1, 182.6, 177.7) are far above the noise plateau near 12.7, so rank 5 keeps 95.5% of the energy with 5% of the parameters (relative error 0.213; rank 10 only improves it to 0.203). Power iteration reached 201.2 after 1 step and 219.7 after 30 against the true 222.7: slow because the top two values are close. A weight update with 4 real directions was approximated to a relative error of 0.053 at rank 4 (3.1% of the parameters), but 0.801 at rank 1 and 0.629 at rank 2.',
   run: { cmd: run('svd') } },
 { title: 'Differentiate numerically and verify a backward pass',
   what: 'Estimate a derivative with forward and central differences across step sizes from 0.1 to 1e-14, then write a two-layer network\'s backward pass by hand and compare it with numerical gradients, once correct and once with one wrong factor, and check the softmax cross-entropy gradient p - y. Predict the best step size and which version the check catches.',
   files: [cmdf('gradients')],
   hood: 'The forward-difference error fell from 0.144 at h = 0.1 to 2.2e-08 at 1e-08 and then rose to 0.019 at 1e-14 as rounding error took over; the central difference was 2.7e-03 at 0.1, 2.9e-11 at 1e-05 and also failed at 1e-14 (0.019). The correct backward pass differed from the numeric gradient by at most 5.5e-08 and the version with a stray 0.5 factor by 0.33. For softmax with cross-entropy the analytic gradient (probabilities minus the one-hot label) matched the numeric one to 3.0e-10.',
   run: { cmd: run('gradients') } },
 { title: 'Optimise: step sizes, conditioning, momentum, Adam and batches',
   what: 'Run gradient descent, momentum, Adam and (on a quadratic) Newton\'s method on problems with condition numbers from 1 to 1,000, scan step sizes around the stability limit, run the optimisers on the Rosenbrock valley, and train a logistic regression with batch sizes 1, 32 and 2,000. Predict how iteration counts scale with the condition number.',
   files: [cmdf('optim')],
   hood: 'Plain descent with the best fixed step needed 1, 71, 709 and 7,082 iterations for condition numbers 1, 10, 100 and 1,000; momentum 0.9 with a hand-set rate needed 249, 264 and 1,246 (slower at 10); Adam took 189 whatever the condition number on this diagonal problem; Newton needed 1. For condition number 100 a step of 0.0199 converged in 1,375 steps, 0.0201 diverged after 2,777 and 0.05 after 20. On Rosenbrock plain descent reached 3.8e-03 in 5,000 steps, momentum 2.0e-10 and Adam 1.0e-23. Batch 1 made 2,000 updates an epoch and reached a loss of 0.398, batch 32 reached 0.411 and the full batch only 0.667.',
   run: { cmd: run('optim') } },
 { title: 'Apply Bayes\' rule and simulate it',
   what: 'Compute the probability of disease given a positive test for a 1% prevalence, 95% sensitivity and 5% false-positive rate, check it by simulating a million people, add a second independent test, measure Monte Carlo error against the number of samples, and reproduce the birthday problem and a Simpson\'s-paradox table. Predict the posterior before you run it.',
   files: [cmdf('prob')],
   hood: 'P(disease | positive) is 0.1610 exactly and 0.1617 in a simulation of 1,000,000 people; two independent positive tests give 0.7848 (simulated 0.7861). The error of a Monte Carlo estimate of pi was about 0.098 with 100 samples, 0.017 with 10,000 and 0.0014 with 1,000,000. With 23 people the chance of a shared birthday is 0.507 (simulated 0.516). In the Simpson\'s example treatment A won in both groups (93% against 87%, and 73% against 69%) and lost overall (78% against 83%), because it was given to far more severe cases.',
   run: { cmd: run('prob') } },
 { title: 'Derive cross-entropy and KL divergence from likelihood',
   what: 'Fit a coin and a Gaussian by maximum likelihood, show that the (n-1) correction removes the bias of the variance, verify that cross-entropy with one-hot labels equals the negative log-likelihood of the true class, compute entropy and KL divergence in both directions, and change the softmax temperature. Predict the sign and size of the variance bias.',
   files: [cmdf('dist')],
   hood: '13 heads in 50 flips gave a likelihood peak at 0.26 (k/n). The product of 1,000 probabilities near 0.1 underflows to 0.0, which is why we sum logs. Averaged over 100,000 samples of size 5, the divide-by-n variance was 3.206 and the divide-by-(n-1) variance 4.008 (truth 4). The mean negative log-likelihood and the one-hot cross-entropy both came to 1.80041; a model 90% sure and right costs 0.105, 90% sure and wrong 3.401. KL(P||Q) was 0.1838 and KL(Q||P) 0.1920, and cross-entropy equalled entropy plus KL (0.8018 + 0.1838 = 0.9856). Temperature 0.25, 1 and 4 gave entropies of 0.094, 0.847 and 1.080.',
   run: { cmd: run('dist') } },
 { title: 'Test the coverage of intervals and the cost of many tests',
   what: 'Measure how often the Wald and Wilson 95% intervals cover the truth for rare events, watch the central limit theorem on skewed data, bootstrap a median, and compute and simulate the chance of a false positive across many tests, plus the sample size needed for a 2-point difference. Predict the Wald coverage at a true rate of 2%.',
   files: [f('common.py (wilson)', common.slice(common.indexOf('def wilson'), common.indexOf('def cosine')).trim()), cmdf('stats')],
   hood: 'With 40 trials the Wald interval covered 92.2%, 91.6%, 86.7% and 55.4% for true rates 0.5, 0.1, 0.05 and 0.02, against 96.1%, 94.0%, 95.6% and 95.7% for Wilson. The skewness of a mean of exponential draws fell as 2 over the square root of n (2.02, 0.89, 0.37, 0.15 for n = 1, 5, 30, 200). The bootstrap interval for the median of 60 skewed values was 0.721 to 1.668 (sample median 1.194, true 1.000). With 20 independent null tests the chance of at least one p < 0.05 is 0.642 (simulated 0.646); Bonferroni brings it to 0.049. Detecting a 2-point accuracy difference near 90% needs about 3,500 items per model when unpaired.',
   run: { cmd: run('stats') } },
 { title: 'Break and repair softmax, variance and sums in floating point',
   what: 'Print the limits of float16, float32 and float64, compute softmax of large logits and the log of a softmax naively and stably, compute the variance of data around 1e9 three ways, and sum ten million small numbers in float32. Predict which textbook formulas fail.',
   files: [cmdf('numerics')],
   hood: 'float16 reaches only 65,504 and carries about 3 digits, float32 about 6 and float64 about 15. The naive softmax of logits 1000, 1001, 1002 returns NaN; subtracting the maximum gives 0.09, 0.2447, 0.6652. The log of a softmax with logits 0 and -800 is -inf computed directly and -800 with log-sum-exp. For 100,000 values near 1e9 the formula E[x^2] - E[x]^2 gave 384.0 and the two-pass and Welford methods 1.0003 (true 1). float32 cannot add 1 to 16,777,216, and log(1 + 1e-16) is 0 while log1p gives 1e-16.',
   run: { cmd: run('numerics') } },
 { title: 'Put it together: why attention divides by the square root of d',
   what: 'Build batched attention scores with a causal mask and check the shapes, measure the standard deviation of query-key dot products against the dimension, compare the largest attention weight with and without the 1/sqrt(d) factor, and measure the norm of the softmax Jacobian in both cases. Predict the largest weight at d = 1,024 without scaling.',
   files: [cmdf('attention')],
   hood: 'Q, K and V of shape (2, 5, 8) give scores and weights of shape (2, 5, 5), rows summing to 1, with exactly 0 weight on later tokens under the causal mask. The standard deviation of q.k was 2.00, 4.00, 8.04, 16.02 and 31.94 for d = 4, 16, 64, 256 and 1,024 (the square root of d). The mean largest of 16 weights was 0.422, 0.687, 0.845, 0.924 and 0.960 unscaled and 0.234 to 0.249 scaled. The mean norm of the softmax Jacobian fell from 0.3257 at d = 4 to 0.0533 at d = 1,024 unscaled and stayed near 0.30 when scaled: a saturated softmax passes almost no gradient.',
   run: { cmd: run('attention') } },
 { title: 'Constrain an optimisation: convexity, Lagrange multipliers and ridge',
   what: 'Run the chord test for convexity, start gradient descent from four points on a convex and a non-convex function, solve an equality-constrained problem through its stationarity system, check an active and an inactive inequality constraint and compare ridge regression with a norm-constrained fit. Predict how many minima each function has and what the multiplier is when the constraint is inactive.',
   files: [cmdf('constrained')],
   hood: 'x^2 and |x| had 0 chord violations in 20,000 trials while x^4 - 3x^2 + x had 4,133, and descent from four starts reached two different minima (f = -3.5139 and -1.0702). Minimising x^2 + y^2 on x + y = 1 gave x = y = 0.5 with objective 0.5, and the gradient (1, 1) was parallel to the constraint gradient. For (x - 2)^2 with x <= 1 the constraint was active with multiplier 2.0, and with x <= 3 it was inactive with multiplier 0. Ridge solutions with lambda 1, 20 and 200 (|w| 3.6962, 2.7238, 0.7990) matched a norm-constrained fit of the same radius to within 1e-15.',
   run: { cmd: run('constrained') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
