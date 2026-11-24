/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'framing',short:'Framing, baselines',title:`Framing a problem: target, metric and a baseline before any model`,
 body:[
  `Classical machine learning starts with decisions that have nothing to do with algorithms: what exactly is predicted (a number, a yes or no, a group), what the model will be used for, how success is measured, and what you would do without a model. Write the metric in terms of the decision: if a missed default costs twenty times a wrongly declined loan, accuracy is the wrong yardstick. Then build a baseline: the mean for a regression, the base rate or "approve everyone" for a classifier, a one-line rule. The lab's house-price baseline (always predict the training mean) has a test error of 116.0 against 18.5 for a linear model, and "approve everyone" is 93.4% accurate on the loan data while finding no defaults.`,
  `A model is only worth deploying if it beats the baseline by enough to matter, measured on data it has not seen. Keep a held-out test set from the start, touch it as rarely as possible, and write down the split rule (random, by time, by customer) because it decides what your number means.`],
 analogy:`Like estimating a project: you do not compare the new plan to nothing, you compare it to how the team already does the job.`,
 codes:[
  {file:'Instead of: starting from the algorithm',lang:'text',code:`"Let's try gradient boosting on the loans data and see the accuracy."`},
  {file:'Try: decision, metric and baseline first',lang:'text',code:`decision: which 15% of applicants get a manual review
metric: defaults caught in the flagged 15% (recall), with an interval
baseline: review a random 15% -> catches about 15% of defaults; a rule: debt_ratio > 0.5
split: train on months 1-12, test on months 13-24 (the way it will be used)`}],
 say:`I define the decision, the metric and a baseline first, and I keep a held-out test set whose split rule matches how the model will be used.`},

{id:'linear',short:'Linear regression',title:`Linear regression: the normal equations, gradient descent and why scale matters`,
 body:[
  `A linear regression predicts a number as a weighted sum of features plus an intercept, and the least-squares weights have a closed form (the normal equations: solve (A transposed A) w = A transposed y). On the lab's 300 synthetic houses it recovered the true coefficients closely (2.03, 7.51, -0.77 and -3.12 against 2.1, 6, -0.9 and -3.2) with a test RMSE of 18.5, about the noise level of 18 built into the data, and R-squared 0.975. Coefficients are only interpretable as "effect holding the others fixed" when the model is right and features are not strongly correlated: rooms and size move together, which is why the rooms coefficient is the least accurate.`,
  `Gradient descent reaches the same answer iteratively, and it is sensitive to feature scale. With raw features (size up to 200, rooms 1 to 6) a learning rate of 0.1 diverged after 4 steps; with standardised features the same rate converged to a training error of 344, identical to the closed form; with raw features and a tiny rate of 1e-5 it was still at 687 after 500 steps. Standardise features before any method that uses gradients, distances or penalties. A residual check (spread of errors for cheap and expensive houses: 20.0 and 17.0) and a plot of residuals against fitted values catch non-constant variance and curvature.`],
 analogy:`Like fitting a line through a cloud of points with a rubber band: the closed form places it in one step, while gradient descent walks downhill, and a lopsided scale makes the valley so narrow that every step overshoots.`,
 codes:[
  {file:'Instead of: gradient descent on raw, unequal scales',lang:'py',code:`w, history = gd_linear(X_raw, y, lr=0.1, steps=500)        # size is 40-200, rooms is 1-6: diverges after 4 steps`},
  {file:'Try: standardise, or use the closed form',lang:'py',code:`sc = Scaler().fit(X_train); w, history = gd_linear(sc.transform(X_train), y_train, lr=0.1, steps=500)
w_exact = np.linalg.solve(A.T @ A, A.T @ y)       # same answer in one step when the problem is small`}],
 say:`Least squares has a closed form and a clear interpretation under assumptions; I standardise features before using gradients, and I check residuals, not just R-squared.`},

{id:'loss',short:'Outliers, loss',title:`Outliers and the choice of loss`,
 body:[
  `Squared error punishes large mistakes heavily, so a few bad rows can drag the fit. In the lab, adding 900 to the price in just 3 of 210 training rows turned the rooms coefficient from +7.51 into -3.04, moved every other coefficient, and raised the test RMSE from 18.5 to 26.6 (mean absolute error 14.9 to 21.7). The same data without the typos was fine; the damage came from three rows out of 210.`,
  `Defences, in order: look at the data and fix real errors, plot the residuals, use a loss that is less sensitive (absolute error or Huber loss), cap or winsorise extreme values when that matches the business, and use models that split rather than extrapolate (trees). Choose the loss to match the cost of errors: if being 100 off is ten times as bad as being 10 off, squared error fits; if it is only proportionally worse, absolute error does.`],
 analogy:`Like an average salary in a room when a billionaire walks in: the mean follows the outlier, the median barely moves.`,
 codes:[
  {file:'Instead of: fitting without looking at the rows',lang:'py',code:`w = ridge_fit(X, y)                                # three typo'd prices rewrite every coefficient`},
  {file:'Try: inspect residuals, then choose a loss to match the cost',lang:'py',code:`res = y - predict(w, X); suspects = np.argsort(-np.abs(res))[:10]      # look at them before dropping anything
# squared error if big misses are disproportionately costly, absolute or Huber loss if outliers are noise`}],
 say:`Squared error amplifies outliers, so I look at the largest residuals, fix genuine errors and pick the loss that matches how costly big misses are.`},

{id:'regularize',short:'Regularisation, bias-variance',title:`Overfitting, bias and variance, and regularisation`,
 body:[
  `A model that is too simple misses structure (high bias); one that is too flexible fits noise (high variance). The lab fitted polynomials of rising degree to 15 noisy points from a sine curve: degree 3 had a test RMSE of 0.143, degree 8 had 0.394, degree 11 had 1.376, and degree 14, which passes through every training point (train error 0.000), had a test error of 18.265. Training error fell the whole way down; only held-out error showed the problem.`,
  `Regularisation shrinks the weights. With 60 training rows and 40 features of which 8 matter, ordinary least squares had a training RMSE of 2.55 and a test RMSE of 7.02, against a noise floor of 4.00. Ridge (penalise squared weights) at lambda 5 brought test RMSE to 6.54 and kept all 40 coefficients; lasso (penalise absolute weights) at lambda 0.6 reached 5.43 with only 14 non-zero coefficients, and at 1.0 reached 5.55 with 8. Lasso also selects features. Choose lambda by cross-validation, never on the test set, and standardise features first so the penalty treats them alike.`],
 analogy:`Like a student who memorises past exam answers: a perfect record on the practice papers and nothing to show on a new question, until you limit how much they may memorise.`,
 codes:[
  {file:'Instead of: choosing flexibility by training error',lang:'py',code:`best = min(degrees, key=lambda d: train_rmse(fit(d)))        # always the most flexible model`},
  {file:'Try: choose the penalty on held-out data',lang:'py',code:`for lam in (0.1, 0.3, 0.6, 1.0, 2.0):
    w = lasso_fit(Xs_train, y_train, lam); scores[lam] = rmse(y_val, linear_predict(w, Xs_val))
lam = min(scores, key=scores.get)             # then evaluate once on the test set`}],
 say:`Training error always improves with flexibility, so I choose complexity and penalties on held-out data, and use lasso or ridge when features are many and rows are few.`},

{id:'logistic',short:'Logistic regression',title:`Logistic regression: probabilities, log-odds and a linear boundary`,
 body:[
  `Logistic regression models the log-odds of the positive class as a linear function of the features and turns it into a probability with the sigmoid function. It is trained by maximising likelihood (the lab uses Newton's method with an L2 penalty), outputs probabilities that can be ranked or thresholded, and its coefficients read as log-odds per unit change: on the standardised loan features, debt ratio was +0.68, late payments +0.52, income -0.54 and the three noise columns about zero (-0.01, +0.05, -0.01).`,
  `Its boundary is linear in the features you give it, so interactions and curves must be added by hand (a product of two features, a bucketed income). That limit is why the tree models in the lab beat it on the loan data, whose risk jumps when debt ratio is high and payments are late: AUC 0.718 for logistic regression against 0.773 for boosting. It remains an excellent baseline: fast, stable, interpretable and usually well calibrated when trained without class weights. A support vector machine keeps the linear boundary but changes the loss to the hinge, max(0, 1 - margin), which is exactly 0 once a point is beyond the margin (the logistic loss is 0.313 at margin 1), so only points on or inside the margin shape the fit: with C = 0.01, 1 and 100 the margin width was 201.66, 3.86 and 1.35, and refitting on only the 160 points inside the margin gave the same test accuracy (0.843 against 0.842). A linear SVM scored 0.7 on a ring and 1.0 after adding x1^2 + x2^2, which is the idea behind kernels, and rescaling one feature by 100 cut test accuracy from 0.842 to 0.733, so standardise first.`],
 analogy:`Like a points system for a risk score: each factor adds or subtracts points, the total becomes a probability, and the same weights apply to everyone.`,
 codes:[
  {file:'Instead of: a hard threshold on a raw score',lang:'py',code:`pred = (X @ w > 0)          # no probability, no way to rank, no way to choose a cost-based cut-off`},
  {file:'Try: fit probabilities, then choose the threshold for the decision',lang:'py',code:`w = logistic_fit(Xs_train, y_train, lam=1.0)
p = logistic_proba(w, Xs_test)                  # rank, calibrate, then pick a threshold from costs`}],
 say:`Logistic regression gives calibrated, interpretable probabilities with a linear boundary; I add interactions by hand and always keep it as the baseline.`},

{id:'metrics',short:'Classification metrics',title:`Classification metrics: why accuracy lies, and ROC against precision-recall`,
 body:[
  `With 6.6% defaults, a model that approves everyone is 93.4% accurate and finds none. Look at the confusion matrix and at precision (of those flagged, how many were right), recall (of the true positives, how many were found) and F1. The lab's logistic model at the default 0.5 threshold was 93.4% accurate with 1.3% recall, flagging 4 of 2,400 applicants; at a threshold of 0.1 it flagged 404 with 44.0% recall and 17.3% precision while accuracy fell to 82.4%, so the "worse" model on accuracy was the useful one.`,
  `ROC AUC is the probability that a random positive scores above a random negative, independent of threshold and of the base rate (0.718 here); average precision summarises the precision-recall curve and is more sensitive to the rare class (0.242 here, against 0.066 for a no-skill model). With rare positives, use precision-recall for communication and ROC AUC for ranking, and always attach an interval: the test set had only 159 defaults.`],
 analogy:`Like a smoke alarm that never rings: it is correct on 99% of days and useless on the day that matters.`,
 codes:[
  {file:'Instead of: reporting accuracy on imbalanced data',lang:'py',code:`print("accuracy", (pred == y).mean())              # 93.4% for a model that never flags anyone`},
  {file:'Try: confusion matrix, precision, recall and a ranking metric',lang:'py',code:`tp, fp, fn, tn = confusion(y, pred); precision, recall, f1 = prf(y, pred)
print(auc(y, score), avg_precision(y, score), "vs base rate", y.mean())`}],
 say:`On imbalanced data I report precision, recall and a ranking metric with intervals, because accuracy can be high for a model that finds nothing.`},

{id:'threshold',short:'Thresholds, costs',title:`Choosing a threshold from costs, not from 0.5`,
 body:[
  `A classifier outputs scores; the decision is a threshold, and 0.5 is only right when the two errors cost the same and the probabilities are calibrated. If a missed default costs 20 and a wrongly declined loan costs 1, the break-even probability is 1 divided by 21, about 0.048. In the lab the plain logistic model at 0.5 cost 3,142 on the test set (worse than approving everyone at 3,180 almost), while at its best threshold of 0.03 it cost 1,853, below declining everyone (2,241).`,
  `The cost-optimal threshold depends on the probabilities being honest. The class-weighted model's best threshold was 0.35, not 0.048, because weighting inflates its probabilities (see calibration). Pick the threshold on validation data, not the test set, and revisit it when costs or base rates change; a capacity constraint ("review the riskiest 15%") is just another way to set it.`],
 analogy:`Like setting an airport alarm sensitivity: the right level depends on the cost of a missed threat against the cost of every false alarm, not on a default dial position.`,
 codes:[
  {file:'Instead of: the default threshold',lang:'py',code:`flag = score >= 0.5            # flagged 4 of 2,400 applicants in the lab`},
  {file:'Try: minimise expected cost on validation data',lang:'py',code:`cost = lambda t: 20 * missed(y_val, score_val >= t) + 1 * false_alarms(y_val, score_val >= t)
t = min(np.linspace(0.01, 0.9, 90), key=cost)`}],
 say:`I set the threshold from the costs of each error (or a capacity limit) on validation data, not at 0.5.`},

{id:'trees',short:'Decision trees',title:`Decision trees: splits, depth and interpretability`,
 body:[
  `A decision tree repeatedly splits the data on one feature at a threshold, choosing the split that most reduces impurity (for 0/1 labels, the squared-error split used in the lab is equivalent to the Gini criterion), and predicts the average label in each leaf. Trees capture interactions and non-linear effects without feature engineering, need no scaling and read as rules: the lab's tree put 77.9% of applicants with two or more late payments, a debt ratio above 0.45 and an income above 28k into the default group (95 of them), against 2.6% for low-debt, no-late-payment applicants.`,
  `Depth controls flexibility. Training AUC rose from 0.620 at depth 1 to 0.947 at depth 12 (101 leaves) while validation AUC peaked at depth 4 (0.724) and fell to 0.616. Limit depth, require a minimum number of rows per leaf, prune, or average many trees. A single tree is unstable: small changes in data can change the top split.`],
 analogy:`Like a game of twenty questions: each question narrows the set, and asking too many specific ones ends with a question per person, which memorises the group.`,
 codes:[
  {file:'Instead of: growing until every leaf is pure',lang:'py',code:`t = Tree(max_depth=12, min_leaf=1).fit(X, y)        # train AUC 0.947, validation AUC 0.616`},
  {file:'Try: pick the depth on validation data, with a minimum leaf size',lang:'py',code:`for d in (1, 2, 3, 4, 6, 8, 12): scores[d] = auc(y_val, Tree(d, 10).fit(X_tr, y_tr).predict(X_val))
best = max(scores, key=scores.get)         # depth 4 in the lab`}],
 say:`Trees capture interactions and read as rules, but they overfit with depth, so I choose depth and leaf size on validation data and prefer ensembles for accuracy.`},

{id:'ensembles',short:'Forests, boosting',title:`Ensembles: bagging, random forests and gradient boosting`,
 body:[
  `Bagging trains many trees on bootstrap samples and averages them, which cuts variance; a random forest also lets each split see only a random subset of features, which decorrelates the trees. Gradient boosting builds shallow trees one after another, each fitted to what the ensemble so far gets wrong, which cuts bias. On the lab's loan test set the AUC was 0.718 for logistic regression, 0.738 for a single depth-4 tree, 0.753 for a 60-tree forest and 0.773 for 100 boosted depth-3 trees; average precision rose from 0.242 to about 0.37 for all the tree models.`,
  `Boosting usually wins on tabular data but has more knobs (number of trees, learning rate, depth, minimum leaf) and overfits if pushed. Tune on validation data, use early stopping, and remember the winner's curse: the best of 20 configurations scored 0.733 on validation and 0.765 on the test set in the lab, and picking by test score would have reported 0.773, a number no fresh data would reproduce. The lab's boosting is a simplified first-order version; libraries add second-order leaf values, regularisation and speed.`],
 analogy:`Bagging is asking many independent advisors and averaging; boosting is a relay in which each runner corrects the previous one's mistakes.`,
 codes:[
  {file:'Instead of: tuning on the test set',lang:'py',code:`best = max(configs, key=lambda c: auc(y_test, Boost(**c).fit(X_tr, y_tr).predict(X_test)))   # the test score is now optimistic`},
  {file:'Try: tune on validation, report the test score once',lang:'py',code:`best = max(configs, key=lambda c: auc(y_val, Boost(**c).fit(X_tr, y_tr).predict(X_val)))
print(auc(y_test, Boost(**best).fit(X_tr, y_tr).predict(X_test)))      # touched once`}],
 say:`Forests average trees to cut variance and boosting adds trees to cut bias; I tune on validation data and touch the test set once.`},

{id:'kmeans',short:'k-means, clustering',title:`Clustering with k-means: initialisation, choosing k and scale`,
 body:[
  `k-means alternates between assigning each point to its nearest centre and moving each centre to the mean of its points, minimising the sum of squared distances (inertia). It finds a local optimum, so the start matters: with random starts on three clear blobs, 1 of 30 runs got stuck (worst inertia 1,663 against the best 479, adjusted Rand index 0.43); k-means++ seeding, which spreads the first centres apart, got 0 of 30 stuck. Run several starts and keep the lowest inertia.`,
  `Choose k with more than the elbow in inertia (1,724 for k=2, 479 for k=3, 408 for k=4): the silhouette score, which compares each point's distance to its own cluster with the nearest other one, peaked at k=3 (0.672), and the decision should also make sense for the use. Scale matters because distance is the whole method: adding one unrelated column measured in thousands made the clusters useless (adjusted Rand index 0.00) until it was standardised (1.00). Clusters are not ground truth: check they are stable and useful before naming them.`],
 analogy:`Like placing delivery depots: where you start changes where you end up, and measuring one road in metres and another in kilometres sends every depot to the wrong place.`,
 codes:[
  {file:'Instead of: one run on unscaled columns',lang:'py',code:`labels, centres, inertia = kmeans(X, 3)        # income in thousands dominates every distance`},
  {file:'Try: standardise, seed with k-means++, keep the best of several starts',lang:'py',code:`Xs = Scaler().fit_transform(X)
labels, C, inertia = min((kmeans(Xs, 3, init="kmeans++", seed=s) for s in range(10)), key=lambda t: t[2])`}],
 say:`k-means finds a local optimum, so I standardise, use k-means++ with several starts, and judge k by silhouette and by whether the clusters are useful.`},

{id:'pca',short:'PCA, scaling',title:`PCA and dimensionality reduction`,
 body:[
  `Principal component analysis finds the directions of greatest variance, computed from the singular value decomposition of the centred data. When columns are correlated because a few hidden factors drive them, a handful of components keep most of the information: in the lab five measurements built from two hidden factors had component variance shares of 0.768, 0.223 and then about 0.003 for each of the rest, so two components kept 99.1% of the variance.`,
  `Use PCA to remove redundancy, visualise, and speed up models, not as a way to find causes. Components are linear mixtures that are hard to name; they depend on the scale of the inputs (standardise first unless the units are comparable); and high variance is not the same as predictive power, since the direction that separates the classes can have low variance. Fit the transformation on training data only and apply it to the test data.`],
 analogy:`Like summarising a long spreadsheet by a few averages: you keep the big patterns and lose the fine detail, and you must decide which loss is acceptable.`,
 codes:[
  {file:'Instead of: PCA fitted on all rows before splitting',lang:'py',code:`Z, var, Vt = pca(X_all, 2); X_train, X_test = Z[tr], Z[te]       # test rows influenced the components`},
  {file:'Try: fit on training rows, then apply',lang:'py',code:`mu = X_train.mean(0); _, S, Vt = np.linalg.svd(X_train - mu, full_matrices=False)
Z_train, Z_test = (X_train - mu) @ Vt[:2].T, (X_test - mu) @ Vt[:2].T`}],
 say:`PCA keeps the high-variance directions of correlated inputs; I standardise first, fit it on training data only, and do not mistake components for causes.`},

{id:'cv',short:'Cross-validation, leakage',title:`Cross-validation and data leakage`,
 body:[
  `K-fold cross-validation trains on k-1 parts and scores the remaining one, rotating, to give a mean and a spread: the lab's 5-fold AUC was 0.734 (sd 0.018) for logistic regression and 0.767 (sd 0.022) for a random forest. Stratify by class when positives are rare and group by customer when rows from one entity must not appear on both sides. Everything that learns from data (scaling, feature selection, imputation, PCA) belongs inside the fold.`,
  `Leakage makes results look excellent and fail in production. A column known only after the outcome ("sent to collections", set for 87% of defaults and 2% of repayers) lifted cross-validated AUC from 0.734 to 0.960. Selecting the 10 best of 500 noise features on all rows and then cross-validating gave an AUC of 0.834 on coin-flip labels; repeating the selection inside each fold gave 0.505, the truth. If a result looks too good, hunt for leakage before celebrating.`],
 analogy:`Like marking an exam after leaving the answers on the desk: the score is perfect, and it says nothing about what the student knows.`,
 codes:[
  {file:'Instead of: selecting features on all the data first',lang:'py',code:`sel = top_features(X_all, y_all)                      # looked at every row, including the future test folds
cv_score(X_all[:, sel], y_all)                        # AUC 0.834 on pure noise`},
  {file:'Try: every learned step inside the fold',lang:'py',code:`for train_idx, test_idx in folds:
    sel = top_features(X[train_idx], y[train_idx])    # selection sees only the training part
    scores.append(auc(y[test_idx], fit_predict(X[train_idx][:, sel], y[train_idx], X[test_idx][:, sel])))`}],
 say:`I cross-validate with stratified or grouped folds, keep every learned preprocessing step inside the fold, and treat a surprisingly good score as a leakage alarm.`},

{id:'imbalance',short:'Imbalance, calibration',title:`Class imbalance and probability calibration`,
 body:[
  `Rare positives need attention to metrics (see above), not always to resampling. In the lab, class weights (positives counted 14 times) and undersampling the negatives to 3 to 1 barely changed ranking quality (AUC 0.721 and 0.721 against 0.718), but they changed the probabilities: the mean predicted default probability was 0.063 for the plain model, 0.212 for undersampling and 0.408 for class weights, against a true rate of 0.066. If you need probabilities, as a cost-based threshold does, those models are miscalibrated.`,
  `Calibration asks whether "30%" means 30%. The reliability table of the class-weighted model predicted 0.348 on average in one bucket where 5.1% defaulted, with an expected calibration error of 0.346 and a Brier score of 0.1956 (the base-rate predictor scores 0.0613). Fitting a Platt curve (a logistic regression on the score) on a separate calibration split brought the Brier score to 0.0560 and the error to 0.0134 without changing the ranking (AUC 0.721). Calibrate on data the model did not train on, check it again after drift, and prefer a proper scoring rule (log loss, Brier) when you care about probabilities.`],
 analogy:`Like a weather forecaster: ranking days by rain risk is one skill, and saying "70%" on days when it rains 70% of the time is another.`,
 codes:[
  {file:'Instead of: using class-weighted scores as probabilities',lang:'py',code:`w = logistic_fit(Xs, y, sample_weight=weights); p = logistic_proba(w, Xs_new)       # mean 0.408 against a real rate of 0.066`},
  {file:'Try: calibrate on a separate split',lang:'py',code:`score_cal = logit(model(X_cal)); a = logistic_fit(score_cal[:, None], y_cal)        # Platt scaling
p = logistic_proba(a, logit(model(X_new))[:, None])`}],
 say:`Resampling and class weights change probabilities, not ranking, so I recalibrate on a separate split whenever I need honest probabilities for costs or risk.`},

{id:'monitor',short:'Slices, drift',title:`Error analysis, slices and drift: what to check after the average looks fine`,
 body:[
  `A good average hides weak spots. The lab's boosted model had a held-out AUC of 0.776, but for applicants with income under 28k (123 rows, 22 defaults) it was 0.603, and recall by region ranged from 46.2% to 80.0% with intervals as wide as 23.2% to 70.9% on a few dozen defaults. Report metrics per slice with their intervals, read the worst errors by hand, and decide in advance which slices must meet which floor (including slices that matter for fairness and regulation).`,
  `Models also age. Splitting by time is the honest test: random-split AUC was 0.751 and the months 13-24 AUC after training on months 1-12 was 0.739; more telling, the model predicted a mean default probability of 0.064 for the later months while 7.4% defaulted. Monitor input drift with a population stability index (debt ratio reached 0.138, the "watch" band, while the other inputs were below 0.01), watch the model's score distribution and its quality on recent labelled data, and retrain on a schedule or when the signals cross a threshold.`],
 analogy:`Like a delivery network with a healthy average transit time and one region where parcels are always late: the average is right and the customers in that region are not.`,
 codes:[
  {file:'Instead of: one number for everyone, once',lang:'py',code:`print("AUC", auc(y_test, score))          # 0.776, and low-income applicants are at 0.603`},
  {file:'Try: slices with intervals, and a drift check on every release',lang:'py',code:`for name, mask in slices.items(): report(name, auc(y[mask], s[mask]), recall_with_interval(y[mask], s[mask] >= t))
psi_debt = psi(X_train[:, debt], X_recent[:, debt])      # below 0.1 stable, 0.1 to 0.25 watch, above 0.25 investigate`}],
 say:`I report quality per slice with intervals, test on a time split, and monitor input drift and calibration so that a good average does not hide a weak group or an ageing model.`},
{id:'features',short:'Feature engineering',title:`Feature engineering: encoding, missing values and the features that matter more than the model`,
 body:[
  `Models see numbers, so categories must be encoded. A region stored as 0, 1, 2, 3 tells a linear model that region 3 is "three times" region 1; the lab left it that way for the baseline (coefficient +0.07) and one-hot encoded it in the improved model. Other everyday steps: log or bucket skewed amounts, add a missing-value indicator beside an imputed value, cap extreme values, and derive ratios (debt to income) that carry the real signal. Trees are tolerant of scale and monotone transforms; linear models, k-means and anything penalised are not.`,
  `Features often beat algorithms. In the lab, adding two hand-made features (high debt together with two or more late payments, and income under 28k) and one-hot regions to the logistic model lifted its test AUC from 0.718 to 0.788 and its average precision from 0.242 to 0.406, above the 0.773 of boosted trees. I built the data, so I knew which interactions to add; in practice you find them by reading tree splits and error analysis, and you keep each new feature honest by asking whether it would be known at prediction time.`],
 analogy:`Like preparing ingredients before cooking: a good cut and the right seasoning matter more than which pan you use.`,
 codes:[
  {file:'Instead of: a category as an arbitrary number',lang:'py',code:`X = np.column_stack([income, debt_ratio, region_code])        # region 3 is "worth" three times region 1`},
  {file:'Try: one-hot, an interaction and a missing-value flag',lang:'py',code:`onehot = (region[:, None] == np.arange(1, 4)).astype(float)          # region 0 is the reference
risky = ((debt_ratio > 0.45) & (late >= 2)).astype(float)             # an interaction the model could not build alone
X = np.column_stack([income, debt_ratio, late, risky, onehot, income_missing])`}],
 say:`I encode categories properly, handle missing values explicitly and add the interactions that error analysis shows are needed, checking each is known at prediction time.`}
];
