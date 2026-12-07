# Phase 1 results: Weibo (full)

779,164 instances, ego size 50, positive rate 0.250, seeds [0, 1, 2], split 75/12.5/12.5, threshold picked on validation. Mean ± sd across seeds.

| Model | AUC-ROC | AUC-PR | F1 | Precision | Recall |
|---|---|---|---|---|---|
| Active-friend fraction (no training) | 0.4185 ± 0.0032 | 0.2042 ± 0.0019 | 0.3994 ± 0.0012 | 0.2495 | 1.0000 |
| Logistic regression, handcrafted | 0.7160 ± 0.0034 | 0.4223 ± 0.0045 | 0.4930 ± 0.0021 | 0.3623 | 0.7714 |
| Logistic regression, handcrafted + ego features | 0.7668 ± 0.0022 | 0.5049 ± 0.0032 | 0.5344 ± 0.0014 | 0.4308 | 0.7039 |
| GAT + handcrafted (wide & deep) | 0.8092 ± 0.0018 | 0.5683 ± 0.0031 | 0.5704 ± 0.0016 | 0.4707 | 0.7238 |
| GCN + handcrafted (wide & deep) | 0.7967 ± 0.0007 | 0.5454 ± 0.0016 | 0.5587 ± 0.0021 | 0.4490 | 0.7394 |
| GAT + handcrafted + DeepWalk | 0.8275 ± 0.0013 | 0.5989 ± 0.0022 | 0.5902 ± 0.0009 | 0.4845 | 0.7548 |
