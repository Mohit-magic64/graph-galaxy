# Phase 1 results: Weibo (full)

779,164 instances, ego size 50, positive rate 0.250, seeds [0], split 75/12.5/12.5, threshold picked on validation.

| Model | AUC-ROC | AUC-PR | F1 | Precision | Recall |
|---|---|---|---|---|---|
| Active-friend fraction (no training) | 0.4156 ± 0.0000 | 0.2021 ± 0.0000 | 0.3980 ± 0.0000 | 0.2484 | 1.0000 |
| Logistic regression, handcrafted | 0.7185 ± 0.0000 | 0.4240 ± 0.0000 | 0.4937 ± 0.0000 | 0.3623 | 0.7750 |
| Logistic regression, handcrafted + ego features | 0.7689 ± 0.0000 | 0.5055 ± 0.0000 | 0.5353 ± 0.0000 | 0.4375 | 0.6894 |
| GAT + handcrafted (wide & deep) | 0.8112 ± 0.0000 | 0.5704 ± 0.0000 | 0.5711 ± 0.0000 | 0.4703 | 0.7269 |
| GCN + handcrafted (wide & deep) | 0.7964 ± 0.0000 | 0.5436 ± 0.0000 | 0.5579 ± 0.0000 | 0.4481 | 0.7389 |
| GAT + handcrafted + DeepWalk | 0.8288 ± 0.0000 | 0.6012 ± 0.0000 | 0.5905 ± 0.0000 | 0.4835 | 0.7585 |
