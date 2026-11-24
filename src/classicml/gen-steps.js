// Builds data-2-steps.js from the lab code and its recorded output (src/labs/classicml).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'classicml');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'regress|regularize|classify|trees|cluster|cv|imbalance|calibrate|compare|slices|debug|svm';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const common = rd('common.py');
const steps = [
 { title: 'Fit a line two ways and break it with three typos',
   what: 'Generate 300 synthetic houses (price from size, rooms, age and distance plus noise of standard deviation 18), fit a linear regression with the normal equations, then with gradient descent on raw and on standardised features, and finally corrupt three training prices. Predict the test error against the noise level, and what the three typos do to the coefficients.',
   files: [f('common.py (data, ridge_fit, gradient descent)', cut(common, 'def make_house', 'def split') + '\n...\n' + cut(common, 'def add1', 'def lasso_fit') + '\n...\n' + cut(common, 'def gd_linear', 'def logistic_fit')), cmdf('regress')],
   hood: 'The closed form recovered coefficients of 2.03, 7.51, -0.77 and -3.12 (truth 2.1, 6, -0.9, -3.2) and a test RMSE of 18.5, about the noise level, with R2 0.975; always predicting the mean gives 116.0. Gradient descent with learning rate 0.1 diverged after 4 steps on raw features and reached the closed-form training error of 344 on standardised ones; with raw features and a rate of 1e-5 it was still at 687 after 500 steps. Adding 900 to three of 210 training prices flipped the rooms coefficient from +7.51 to -3.04 and raised the test RMSE from 18.5 to 26.6 (mean absolute error 14.9 to 21.7).',
   run: { cmd: run('regress') } },
 { title: 'Watch overfitting appear, and tame it with ridge and lasso',
   what: 'Fit ordinary least squares, ridge and lasso (coordinate descent) to 60 rows with 40 features of which 8 matter, scoring on 2,000 fresh rows against a noise floor of 4.0. Then fit polynomials of rising degree to 15 noisy points of a sine curve. Predict which setting gets closest to the floor and what happens to the training error as the degree grows.',
   files: [f('common.py (ridge and lasso)', cut(common, 'def ridge_fit', 'def linear_predict') + '\n...\n' + cut(common, 'def lasso_fit', 'def gd_linear')), cmdf('regularize')],
   hood: 'Ordinary least squares had a training RMSE of 2.55 and a test RMSE of 7.02 with all 40 coefficients. Ridge at lambda 5 reached 6.54; lasso at lambda 0.6 reached 5.43 with 14 non-zero coefficients, and at 1.0 reached 5.55 with 8, close to the floor of 4.00 but not on it. For the sine curve the test error was 0.143 at degree 3, 0.394 at degree 8, 1.376 at degree 11 and 18.265 at degree 14, where the training error is exactly 0.000: the model passes through every point.',
   run: { cmd: run('regularize') } },
 { title: 'Classify rare defaults and see why accuracy misleads',
   what: 'Generate 8,000 synthetic loans (about 6.6% default) with a debt ratio, late payments, income, age, a region and three noise columns, fit a logistic regression by Newton\'s method, and evaluate it at several thresholds with precision, recall, ROC AUC and average precision. Predict the accuracy and recall at the default threshold of 0.5.',
   files: [f('common.py (loans data, metrics, logistic regression)', cut(common, 'def make_loans', 'def make_house') + '\n...\n' + cut(common, 'def confusion', 'def brier') + '\n...\n' + cut(common, 'def logistic_fit', '# ------------------------------------------------------------------ trees')), cmdf('classify')],
   hood: 'A baseline that approves everyone is 93.4% accurate and finds none of the 159 defaults in the 2,400 test rows. The logistic model at 0.5 is also 93.4% accurate with 1.3% recall, flagging 4 applicants. At 0.1 it flags 404 with 44.0% recall and 17.3% precision (accuracy 82.4%); at 0.05, 973 flagged with 67.9% recall. ROC AUC is 0.718 and average precision 0.242 against 0.066 for no skill. The standardised coefficients show debt ratio +0.68, late payments +0.52, income -0.54 and the three noise columns near zero.',
   run: { cmd: run('classify') } },
 { title: 'Grow trees, a forest and boosted trees, and add the right features',
   what: 'Implement a CART tree (one class, squared-error splits, equal to Gini on 0/1 labels), a bagged random forest and a simplified gradient-boosting classifier, choose a tree depth on a validation split, and compare all of them with the logistic model, including a logistic model with two hand-made features and a one-hot region. Predict which wins and by how much.',
   files: [f('common.py (Tree, Forest, Boost)', cut(common, 'class Tree:', '# ------------------------------------------------------------------ clustering')), cmdf('trees')],
   hood: 'Training AUC rose with depth, from 0.620 at depth 1 to 0.947 at depth 12 (101 leaves), while validation AUC peaked at depth 4 (0.724) and fell to 0.616. On the test set: logistic regression 0.718 (average precision 0.242); single tree 0.738 (0.370); forest 0.753 (0.370); boosting 0.773 (0.377). The logistic model with the interaction (debt ratio above 0.45 with two or more late payments), a low-income flag and one-hot regions reached 0.788 (0.406): the features mattered more than the algorithm, though I built the data and knew which ones to add. Permutation importance ranked income (+0.119) and debt ratio (+0.105) first and the noise columns at about zero.',
   run: { cmd: run('trees') } },
 { title: 'Cluster with k-means, choose k, and see why scale and starts matter',
   what: 'Cluster three Gaussian blobs with k-means from random and from k-means++ starts across 30 seeds, choose k with inertia and silhouette, add an unrelated column measured in thousands, and run PCA on correlated measurements. Predict how many random starts get stuck and what the extra column does.',
   files: [f('common.py (kmeans, silhouette, ari, pca)', cut(common, 'def kmeans', '# ------------------------------------------------------------------ resampling')), cmdf('cluster')],
   hood: 'With random starts 1 of 30 runs ended in a worse solution (inertia 1,663 against the best 479, adjusted Rand index 0.43); with k-means++ none did. Inertia fell from 1,724 at k=2 to 479 at k=3 and 408 at k=4, and the silhouette peaked at k=3 (0.672). Adding a column in thousands dropped the agreement with the true blobs to an adjusted Rand index of 0.00 until the columns were standardised (1.00). PCA on five measurements driven by two hidden factors gave variance shares of 0.768 and 0.223, so two components kept 99.1%.',
   run: { cmd: run('cluster') } },
 { title: 'Cross-validate, and catch three kinds of leakage',
   what: 'Run 5-fold stratified cross-validation for the logistic model and the forest, then add a column that is only known after the outcome, select features on all rows before cross-validating coin-flip labels, and compare a random split with a split by time under drift. Predict how much each leak inflates the score.',
   files: [cmdf('cv')],
   hood: 'Cross-validated AUC was 0.734 (sd 0.018) for logistic regression and 0.767 (sd 0.022) for the forest. The "sent to collections" flag (set for 87% of defaults and 2% of repayers) lifted the logistic AUC to 0.960. Choosing the 10 best of 500 noise features on all 100 rows and then cross-validating gave 0.834 for labels that are coin flips; repeating the selection inside each fold gave 0.505. A random split scored 0.751 while training on months 1-12 and testing on 13-24 scored 0.739, and the model predicted a mean default probability of 0.064 for the later months against an observed 0.074.',
   run: { cmd: run('cv') } },
 { title: 'Handle imbalance and pick a threshold from costs',
   what: 'Train the logistic model plain, with class weights (positives counted 14 times) and on undersampled negatives, compare ranking quality and the probabilities each produces, and choose a threshold for a cost of 20 per missed default and 1 per wrongly declined loan. Predict whether weighting changes the AUC.',
   files: [cmdf('imbalance')],
   hood: 'Ranking barely moved: AUC 0.718 plain, 0.721 weighted and 0.721 undersampled. Probabilities moved a lot: the mean predicted default probability was 0.063, 0.408 and 0.212 against a true rate of 0.066. With costs of 20 and 1 the plain model at 0.5 cost 3,142 (approving everyone costs 3,180, declining everyone 2,241) and at its best threshold of 0.03 cost 1,853; the weighted model cost 1,940 at 0.5 and 1,753 at its best threshold of 0.35, not the 1/21 = 0.048 that calibrated probabilities would suggest.',
   run: { cmd: run('imbalance') } },
 { title: 'Measure calibration and repair it with Platt scaling',
   what: 'Compute the Brier score, log loss and expected calibration error for four models on a separate test set, print a reliability table for the class-weighted model, and fit a Platt curve on a calibration split. Predict which model is worst calibrated and whether Platt scaling changes the AUC.',
   files: [f('common.py (calibration metrics)', cut(common, 'def brier', 'def wilson')), cmdf('calibrate')],
   hood: 'AUC and calibration are different things: the class-weighted logistic model ranked as well as the plain one (0.721 against 0.718) but had a Brier score of 0.1956 (always predicting the base rate scores 0.0613) and an expected calibration error of 0.346. Its reliability table predicted 0.348 on average in a bucket where 5.1% defaulted. Platt scaling on a separate split brought it to a Brier score of 0.0560 and an error of 0.0134 with the AUC unchanged. The plain logistic (ECE 0.0132), forest (0.0066) and boosting (0.0171) were already close on this data.',
   run: { cmd: run('calibrate') } },
 { title: 'Compare models fairly: learning curves, intervals and the winner\'s curse',
   what: 'Plot test AUC against training size for the logistic and boosting models, bootstrap the difference between them on a fixed test set, and pick the best of 20 random boosting configurations on a validation set to see how optimistic a selected score is. Predict the gap and its interval.',
   files: [cmdf('compare')],
   hood: 'Logistic regression plateaued near 0.72 to 0.73 from 500 rows on, while boosting kept improving to 0.770 at 4,000 rows. On the 2,400-row test set (169 defaults) boosting beat logistic regression by +0.042 AUC with a paired bootstrap interval of +0.018 to +0.067. Of 20 random configurations the best on validation scored 0.733 there and 0.765 on the test set (validation median 0.712, worst 0.572); choosing by the test score would have reported 0.773, which no fresh data would reproduce.',
   run: { cmd: run('compare') } },
 { title: 'Check slices, drift and the model after deployment',
   what: 'Evaluate the boosted model on slices (region, low income, young and older applicants) with recall intervals, compute the population stability index of each input between months 1-12 and 13-24, and track the AUC, mean score and default rate by two-month period after training. Predict which slice is weakest and which input drifted.',
   files: [cmdf('slices')],
   hood: 'Overall held-out AUC was 0.776, but for incomes under 28k (123 rows, 22 defaults) it was 0.603, and recall by region ran from 46.2% to 80.0% with intervals such as 23.2% to 70.9% on a dozen or so defaults, too wide to rank the regions. The debt ratio had a PSI of 0.138 (the watch band) while the other inputs were below 0.01. After training the AUC ranged from 0.714 to 0.792 by period, and the mean score of 0.069 to 0.090 stayed close to default rates of 0.068 to 0.085, apart from the last period (0.090 against 0.070).',
   run: { cmd: run('slices') } },
 { title: 'Maximise a margin: hinge loss, the C setting and the kernel idea',
   what: 'Compare the hinge and logistic losses, fit a linear soft-margin SVM by sub-gradient descent at three values of C, drop every point beyond the margin and refit, try a ring that no line separates with and without a squared-radius feature, and rescale one feature by 100. Predict what a larger C does to the margin width and which points decide the boundary.',
   files: [cmdf('svm')],
   hood: 'The hinge loss is exactly 0 at margin 1 and above (the logistic loss is still 0.313 there). With C = 0.01, 1 and 100 the margin width 2/|w| was 201.66, 3.86 and 1.35 and the points on or inside the margin fell from 200 to 160 to 80, while test accuracy stayed near 0.85 on this overlapping data (0.848, 0.842, 0.846). Refitting on only the 160 points on or inside the margin gave test accuracy 0.843 against 0.842 for all 200. A linear SVM reached 0.7 training accuracy on a ring and 1.0 after adding x1^2 + x2^2; multiplying one feature by 100 dropped test accuracy from 0.842 to 0.733.',
   run: { cmd: run('svm') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
