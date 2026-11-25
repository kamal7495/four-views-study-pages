/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'classicml-q-01',short:`Baseline`,q:`On the loan data a model that approves everyone is 93.4% accurate. What does that tell you about a new model scoring 94%?`,
 opts:["Almost nothing: it barely beats the do-nothing baseline; use recall and precision","The new model is clearly good, since 94% is above 90%","The data is wrong, because accuracy above 90% is impossible on a task like this one","The baseline is broken, since it never predicts a default"],ans:0,
 exp:`With 6.6% defaults the baseline already scores 93.4% and finds no defaults. Compare against that baseline, and measure what the decision needs (recall of defaults at a workable precision).`},
{id:'classicml-q-02',short:`Cost threshold`,q:`A missed default costs 20 and a wrongly declined loan costs 1. With calibrated probabilities, where is the break-even threshold?`,
 opts:["0.50, because it is the usual threshold for a yes or no decision","0.048 (1 in 21): flag anyone whose default probability exceeds it","0.95, because the model must be very sure before it flags anything","0.20, because missed defaults cost 20 and the threshold is a percentage"],ans:1,
 exp:`Flag when p x 20 > (1 - p) x 1, i.e. p > 1/21, about 0.048. In the lab the plain model's best threshold was 0.03 and cost 1,853 against 3,142 at 0.5.`},
{id:'classicml-q-03',short:`Scaling and GD`,q:`Gradient descent with learning rate 0.1 diverged on raw house features but converged on standardised ones. Why?`,
 opts:["Standardising adds more data, so the optimiser has more to learn from at each single step","Gradient descent cannot work on prices, whatever the feature scales","Very different feature scales make a narrow valley, so one learning rate overshoots","The learning rate is automatically reduced for standardised features"],ans:2,
 exp:`Size (40 to 200) and rooms (1 to 6) have different scales, so the same step is too large for one and too small for another. Standardising fixed it (training MSE 344, equal to the closed form).`},
{id:'classicml-q-04',short:`Three typos`,q:`Three typo'd prices out of 210 training rows turned the rooms coefficient from +7.51 into -3.04. What should you do first?`,
 opts:["Remove all rows that have a price over 300, as they must be wrong","Collect ten times more data, so that the typos average out in time","Switch to a model with many more parameters, so that it can absorb the typos easily","Look at the largest residuals and raw rows, fix real errors, consider a robust loss"],ans:3,
 exp:`Squared error amplifies outliers. Inspect the biggest residuals, correct genuine errors, and choose a loss to match the cost of big misses; deleting rows by a rule without looking can remove real signal.`},
{id:'classicml-q-05',short:`Train vs test`,q:`Ordinary least squares had a training RMSE of 2.55 and a test RMSE of 7.02 against a noise floor of 4.0. What is going on?`,
 opts:["Overfitting: 40 features for 60 rows fit noise, so shrink or select features","The test set is wrong, since its error should always equal the training error","The noise is random, so the gap between the two errors is meaningless","The model underfits, because the training error is below the noise floor"],ans:0,
 exp:`A training error below the noise floor (2.55 against 4.0) is a sign of fitting noise. Ridge reached 6.54 and lasso 5.43 on the same data.`},
{id:'classicml-q-06',short:`Lasso vs ridge`,q:`Which statement about lasso and ridge is correct?`,
 opts:["Ridge sets many coefficients exactly to zero, and lasso only shrinks them","Lasso can set coefficients to exactly zero, so it selects features; ridge only shrinks","They are identical, because both add a penalty to the same squared error","Both need no choice of lambda, since the penalty strength is set automatically for you"],ans:1,
 exp:`The absolute-value penalty of lasso gives sparse solutions (14 non-zero coefficients at lambda 0.6 in the lab, 8 at 1.0); ridge kept all 40. Choose lambda on validation data.`},
{id:'classicml-q-07',short:`Degree 14`,q:`A degree-14 polynomial fits 15 points with a training error of 0.000 and a test error of 18.265. What is the lesson?`,
 opts:["Training error is the best guide to quality, so degree 14 is the best model","The test points are too noisy, so the test error should be ignored","Training error can reach zero by memorising noise; only held-out error shows generalisation","Polynomials are never useful, so a neural network should be used instead of them every time"],ans:2,
 exp:`Flexibility always lowers training error. The test error fell to 0.143 at degree 3 and then rose to 1.376 at degree 11 and 18.265 at degree 14.`},
{id:'classicml-q-08',short:`Coefficients`,q:`On standardised features, the debt-ratio coefficient of a logistic regression is +0.68. How do you read it?`,
 opts:["A 68% chance of default for every borrower with a high debt ratio","Each additional debt point raises the default probability by 0.68 percentage points, always","Debt ratio explains 68% of the variation in whether loans default","One standard deviation more debt ratio adds 0.68 to the log-odds, other features fixed"],ans:3,
 exp:`Logistic coefficients are changes in log-odds, not probabilities; the effect on probability depends on where you start. Standardising makes coefficients comparable (income -0.54, late payments +0.52, noise columns near 0).`},
{id:'classicml-q-09',short:`Recall at 0.5`,q:`At a threshold of 0.5 the model is 93.4% accurate and flags 4 of 2,400 applicants. What does it show?`,
 opts:["The threshold is wrong for rare positives: recall was 1.3%, and a lower one finds more","A high accuracy proves that the model is working as it should","The model is overfitted, since flagging so few applicants means that it is too complex","The test set contains no defaults, so the model has nothing to find"],ans:0,
 exp:`There were 159 defaults. Probabilities for a 6.6% event rarely reach 0.5, so thresholds near the base rate are needed: at 0.1 the model flagged 404 with 44.0% recall.`},
{id:'classicml-q-10',short:`Average precision`,q:`The model's average precision is 0.242. How should you judge it?`,
 opts:["It is poor, because it is below 0.5, and 0.5 is the pass mark for every classifier","Against the no-skill value, the base rate of 0.066: it is about four times better","It cannot be judged, since average precision has no reference value","It is excellent, because it is above the ROC AUC of 0.718"],ans:1,
 exp:`For precision-recall metrics the no-skill reference is the positive rate, not 0.5. ROC AUC and average precision are on different scales and answer different questions.`},
{id:'classicml-q-11',short:`Tree depth`,q:`Training AUC rose from 0.620 (depth 1) to 0.947 (depth 12) while validation AUC peaked at depth 4 (0.724) and fell to 0.616. Which depth do you use?`,
 opts:["Depth 12, since it has the best score on the training data and the most leaves","Depth 1, since the simplest model is always safest","Depth 4, chosen on validation data, then evaluated once on the test set","Depth 8, as a compromise between the extremes of the table"],ans:2,
 exp:`The training score always improves with depth; the validation score shows when the tree starts memorising. Choose on validation data and keep the test set for the final estimate.`},
{id:'classicml-q-12',short:`Bagging vs boosting`,q:`Which description of random forests and gradient boosting is right?`,
 opts:["Both average independent trees, so they work in the same way","A forest needs scaled features, while boosting does not","Boosting trains all of its trees at once in parallel, while a forest trains one tree after another, each on the same data","A forest averages deep, decorrelated trees to cut variance; boosting adds shallow trees fixing errors"],ans:3,
 exp:`Bagging reduces variance by averaging; boosting reduces bias by fitting residuals sequentially, which gave 0.773 against the forest's 0.753 on the lab's loans.`},
{id:'classicml-q-13',short:`Features vs model`,q:`A logistic regression with two hand-made features reached AUC 0.788, above boosted trees at 0.773. What is the right conclusion?`,
 opts:["Good features can beat a stronger algorithm, provided they are known at prediction time","Boosting is broken, because it should always beat logistic regression","Logistic regression is a better algorithm than boosting, so trees are never needed here","The test set was changed, so the numbers cannot be compared at all"],ans:0,
 exp:`The interaction and the low-income flag encode what the trees found by splitting. In the lab I knew them from building the data; in practice you find them with error analysis and tree splits.`},
{id:'classicml-q-14',short:`k-means starts`,q:`With random starts, 1 of 30 k-means runs ended with inertia 1,663 against the best 479. What do you do in practice?`,
 opts:["Run once and trust the result, since the algorithm always finds the best","Use k-means++ seeding and several restarts, and keep the lowest inertia","Reduce k, because a lower k always avoids the bad solutions","Remove the point that is furthest away from every centre"],ans:1,
 exp:`k-means only finds a local optimum. k-means++ spreads the starting centres (0 of 30 stuck in the lab), and the best of several runs protects against a bad one.`},
{id:'classicml-q-15',short:`Scale in clustering`,q:`Adding an unrelated column measured in thousands dropped the adjusted Rand index to 0.00. Why?`,
 opts:["The extra column has more variance, so the data became too noisy","k-means cannot cluster three-dimensional data, since it works only in two dimensions","The new column dominates the distances, so clusters follow it unless standardised","The clusters moved, so the labels of the blobs were reassigned"],ans:2,
 exp:`Distance is the whole method, so the column with the largest scale decides the clusters. Standardised, the index went back to 1.00.`},
{id:'classicml-q-16',short:`Selection leak`,q:`The 10 best of 500 noise features were chosen on all 100 rows, then cross-validated: AUC 0.834 on coin-flip labels. Why?`,
 opts:["The model discovered a real pattern, since the labels were coin flips","Cross-validation is unreliable on small data, so no number from it can be trusted at all","The folds were too large, which let the model memorise the labels","The selection step had already seen the test folds' labels, so information leaked"],ans:3,
 exp:`Choosing features with all labels lets the held-out rows influence the model. Selecting inside each fold gave 0.505, which is the truth for coin flips.`},
{id:'classicml-q-17',short:`Post-outcome`,q:`A collections flag lifted cross-validated AUC from 0.734 to 0.960. What should you suspect?`,
 opts:["The flag exists only after a default, so it is not available at prediction time","The model is overfitted, since an AUC above 0.9 means that it has too many parameters","The model is excellent, so deployment can go ahead at once","The cross-validation is wrong, because folds cannot contain a flag"],ans:0,
 exp:`The flag is set for 87% of defaults and 2% of repayers, but only after the event. A feature must be known when the prediction is made.`},
{id:'classicml-q-18',short:`Weighted probabilities`,q:`A class-weighted model has the same AUC but a mean predicted default rate of 0.408 against a true 0.066. What do you do if you need probabilities?`,
 opts:["Nothing: probabilities do not matter when the AUC is unchanged","Recalibrate on a separate split (Platt scaling), or train without weights","Raise the threshold to 0.9, which makes the probabilities match","Multiply every score by 0.066, so that the average probabilities line up with reality"],ans:1,
 exp:`Weights distort probabilities but not ranking. Platt scaling brought the Brier score from 0.1956 to 0.0560 and the calibration error from 0.346 to 0.0134 with the AUC unchanged.`},
{id:'classicml-q-19',short:`Winner's curse`,q:`The best of 20 boosting configurations scored 0.733 on validation and 0.765 on test; picking by test would report 0.773. What is the point?`,
 opts:["Validation scores are always lower than test scores, whatever you do","The test set is always the right place to tune, since it is the larger set","Picking the best of many candidates on a set makes its score optimistic","Twenty configurations are too few for a fair comparison"],ans:2,
 exp:`Selecting the maximum of noisy scores inflates it. Tune on validation, report the test score once, and expect the honest figure to be lower than the best one you saw.`},
{id:'classicml-q-20',short:`Weak slice`,q:`Overall AUC is 0.776, but for incomes under 28k it is 0.603 (123 rows, 22 defaults). What do you do?`,
 opts:["Report 0.776, since it is the figure for the whole population","Drop the slice from the test set, so that the result looks consistent","Increase the model's size until the slice score matches the overall figure for all the applicants","Report the slice with its interval, investigate, and decide on a floor or its own model"],ans:3,
 exp:`A good average can hide a weak group. Slices need intervals (this one is small) and an agreed floor for the slices that matter.`},
{id:'classicml-q-21',short:`SVM and C`,q:`In a linear soft-margin SVM, what does raising C do?`,
 opts:["Switches the boundary to a nonlinear kernel automatically", "Narrows the margin, with fewer points inside it", "Widens the margin, which lowers the risk of overfitting", "Drops every support vector so that the fit is simpler"],ans:2,
 exp:`A larger C penalises margin violations more: the lab's margin width fell from 201.66 to 3.86 to 1.35 for C = 0.01, 1 and 100, and the points on or inside the margin from 200 to 160 to 80.`},
{id:'classicml-q-22',short:`SVM scaling`,q:`One feature of an SVM's input is multiplied by 100. What did the lab show?`,
 opts:["Nothing changed, since an SVM is scale-invariant", "Accuracy improved, since larger values separate classes", "Accuracy fell (0.842 to 0.733): standardise first", "Training became faster because the margin got wider"],ans:2,
 exp:`Margin-based models depend on feature scale, so a 100x feature dominated the distance and hurt test accuracy.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'classicml-d-01',title:`The model is 93% accurate and finds no defaults`,
 symptom:`Test set: 2,400 loans, 159 defaults.
always predict "no default": accuracy 93.4%, defaults found 0 of 159
logistic regression at threshold 0.5: accuracy 93.4%, recall 1.3%, ROC AUC 0.718
The dashboard shows "accuracy 93.4%" in green.`,
 file:`report.py`,lang:`py`,code:`print("accuracy", (pred == y).mean())        # look here: the only metric reported`,
 opts:["Accuracy is dominated by repayers; report recall, precision and a ranking metric","The model is excellent, as 93.4% is above the 90% target","The test set is too small, so no metric can be trusted","The model overfits the training data, so more regularisation is needed before release"],ans:0,
 exp:`Accuracy is the same as the do-nothing baseline here. Use recall at a workable precision, AUC or average precision (0.242 against 0.066 for no skill), and choose the threshold from costs.`},
{id:'classicml-d-02',title:`Gradient descent returns infinity`,
 symptom:`raw features (size 40-200, rooms 1-6, age 0-60, distance 1-30), learning rate 0.1: diverged after 4 steps (MSE 1.4e+31)
standardised features, learning rate 0.1: converged, training MSE 344
The closed-form solution gives the same 344.`,
 file:`train.py`,lang:`py`,code:`w, hist = gd_linear(X_train, y_train, lr=0.1, steps=500)        # look here: unscaled features`,
 opts:["The data has missing values, so the gradient is undefined","The learning rate is far too high for such different feature scales; standardise","The model has too few features, so gradient descent cannot converge","The closed form is wrong, so the iterative solution naturally disagrees with it today"],ans:1,
 exp:`One learning rate cannot suit columns whose scales differ by factors of 100. Standardise before any gradient-based method (or use a smaller rate, which was still at 687 after 500 steps).`},
{id:'classicml-d-03',title:`The deepest tree looked best until it was deployed`,
 symptom:`depth 4:  train AUC 0.760, validation AUC 0.724
depth 12: train AUC 0.947, validation AUC 0.616   (101 leaves)
The team picked depth 12 from the training column.`,
 file:`select.py`,lang:`py`,code:`best = max(depths, key=lambda d: auc(y_tr, Tree(d, 10).fit(X_tr, y_tr).predict(X_tr)))      # look here: scored on the training rows`,
 opts:["Deep trees are always better, so depth 12 was the right choice","Validation AUC is too noisy to use, so the training AUC is the better guide here","The choice was scored on the training data, which always rewards memorising","The validation split was wrongly made, so its scores are all too low"],ans:2,
 exp:`Training AUC rises with depth by construction. Choose depth on validation data (depth 4 here), then measure once on the test set.`},
{id:'classicml-d-04',title:`Three typos changed the whole model`,
 symptom:`coefficients (size, rooms, age, distance), clean data:         2.03, 7.51, -0.77, -3.12     test RMSE 18.5
same data, 3 of 210 prices 900 too high:                       2.51, -3.04, -1.54, -3.89    test RMSE 26.6`,
 file:`fit.py`,lang:`py`,code:`w = ridge_fit(X, y)          # look here: no look at the largest residuals, squared error amplifies them`,
 opts:["The test set was updated, so the RMSE comparison is unfair","Linear regression cannot be used on prices at all, so a decision tree is needed first","The model has too many parameters, which makes it unstable","Squared error lets a few rows pull the whole fit; inspect residuals, then fix them"],ans:3,
 exp:`Look at the largest residuals and the raw rows, fix genuine errors, and consider a robust loss. Three rows out of 210 flipped the sign of the rooms coefficient.`},
{id:'classicml-d-05',title:`AUC 0.96 in testing and nothing like it in production`,
 symptom:`cross-validated AUC without the collections flag: 0.734
with the flag: 0.960
the flag is set for 87% of defaults and 2% of repayers, and is only created when the account goes to collections`,
 file:`features.py`,lang:`py`,code:`X = np.column_stack([income, debt_ratio, late_payments, sent_to_collections])        # look here: known only after the outcome`,
 opts:["The flag is not available at prediction time, so the feature leaks the outcome","Cross-validation always inflates scores on imbalanced data","The model is too simple, so a more complex one would score even higher than this","The flag is a noisy feature, so it should be scaled before use"],ans:0,
 exp:`A feature must be computable at the moment of prediction. Audit each column for when it is created and drop anything created after the outcome.`},
{id:'classicml-d-06',title:`Cross-validation says 0.83 on random labels`,
 symptom:`labels are coin flips; 500 noise features; keep the 10 best, then cross-validate: AUC 0.834
repeat the selection inside each training fold: AUC 0.505
The team selected features once, "to save time".`,
 file:`pipeline.py`,lang:`py`,code:`sel = top_features(X_all, y_all)         # look here: uses every row, including the test folds
score = cv(X_all[:, sel], y_all)`,
 opts:["The model found a weak real pattern, which a larger forest would use","Feature selection used the held-out labels, so the test folds leaked into the model","Cross-validation needs at least 1,000 rows, so it cannot be trusted at all with only 100 rows in the data","The noise features were not standardised, which inflated the score"],ans:1,
 exp:`Anything that learns from labels (selection, imputation fit, scaling, PCA) must be fitted on the training part of each fold only.`},
{id:'classicml-d-07',title:`Validated randomly, deployed on next quarter`,
 symptom:`random split AUC 0.751; trained on months 1-12 and tested on 13-24: AUC 0.739
the model predicts a mean default probability of 0.064 for the later months; 7.4% defaulted
mean debt ratio 0.266 in months 1-12, 0.313 in months 13-24`,
 file:`split.py`,lang:`py`,code:`tr, te = random_split(all_rows)         # look here: validation mixes past and future rows`,
 opts:["The model is broken, because the AUC should never change at all between two periods","The default rate is random, so no prediction can be checked later","The data drifts over time, so validate by time and monitor calibration and inputs","The forest has too few trees, so the later months are mispredicted"],ans:2,
 exp:`Production data comes from after the training data. A time split is the honest test, and drift shows in the score distribution and calibration even when the AUC moves little.`},
{id:'classicml-d-08',title:`The same k-means code gives different customer segments`,
 symptom:`random initialisation, 30 seeds on three clear blobs: best inertia 479 (ARI 1.00), worst inertia 1,663 (ARI 0.43)
the production job uses one run with seed taken from the clock`,
 file:`segments.py`,lang:`py`,code:`labels, C, inertia = kmeans(X, 3, init="random", seed=int(time.time()))        # look here: one run, one random start`,
 opts:["k-means is a random algorithm, so its result carries no meaning","The data changed between runs, since customers are added every day","The number of clusters is wrong, so that any choice of k would give unstable results","One random start can hit a local optimum; use k-means++ and keep the best of several"],ans:3,
 exp:`k-means minimises inertia only locally. Seed deterministically, use k-means++, keep the lowest-inertia run, and check cluster stability across samples.`},
{id:'classicml-d-09',title:`Class weights fixed the recall and broke the risk numbers`,
 symptom:`class-weighted logistic regression: AUC 0.721 (plain: 0.718)
mean predicted default probability 0.408, observed rate 0.066
Brier 0.1934 (plain 0.0567); the pricing team multiplies the scores by exposure to estimate expected loss`,
 file:`train.py`,lang:`py`,code:`w = logistic_fit(Xs, y, sample_weight=np.where(y == 1, 14, 1))        # look here: weights distort the probabilities`,
 opts:["Weights change the probabilities, not the ranking; recalibrate before using them as risk","The model is poorly trained, so it should simply be trained for many more iterations before it is used","The AUC is too low, so the model should be replaced by a forest","The observed rate is wrong, since defaults were under-reported"],ans:0,
 exp:`Class weights and resampling shift probabilities. Use them for ranking, or recalibrate on a separate split (Platt scaling gave a Brier score of 0.0560).`},
{id:'classicml-d-10',title:`The average is fine and one customer group is not`,
 symptom:`held-out AUC overall 0.776
income under 28k (123 rows, 22 defaults): AUC 0.603
recall by region ranges from 46.2% to 80.0% with intervals as wide as 23% to 71%`,
 file:`evaluate.py`,lang:`py`,code:`print(auc(y_test, score))        # look here: one number for the whole population`,
 opts:["A good overall AUC proves the model is good for every group","Slice metrics with intervals are needed: the low-income group is weak, regions unresolved","The slice result is just random noise, as small slices never differ from the overall average of the whole population","The weak slice is small, so it can be ignored and removed from the report"],ans:1,
 exp:`Report quality by slice with intervals, agree floors for the slices that matter, and collect more data where intervals are too wide to say.`}
];
