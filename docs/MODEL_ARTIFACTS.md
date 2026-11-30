# Model Artifacts

This document describes how to reproduce the trained model artifacts used in BuyBound.

## Overview

BuyBound uses two trained models:

1. **Conversion Model** (`models/conversion_model.joblib`) - Predicts purchase probability based on buyer-product interactions
2. **Reactivation Model** (`models/reactivation_model.joblib`) - Predicts customer repeat purchase probability

Both models are reproducible and can be retrained from public datasets.

## Reactivation Model

The reactivation model trains on the **UCI Online Retail II** dataset, which is automatically downloaded during training.

### Training Command

```bash
# Activate virtual environment
source .venv/bin/activate  # On Windows: .venv\Scripts\activate

# Train the model
npm run ml:train:reactivation
```

This will:
- Download the UCI Online Retail II dataset from https://archive.ics.uci.edu/dataset/502/online+retail+ii
- Clean the transaction data (exclude guests, cancellations, non-products, returns)
- Build customer RFM features with temporal separation
- Train a logistic regression model with scikit-learn
- Save `models/reactivation_model.joblib` (the trained model)
- Save `models/reactivation_metrics.json` (evaluation metrics)
- Save `models/reactivation_customers.json` (customer profiles)

### Model Details

- **Algorithm**: Logistic Regression with balanced class weights
- **Features**: recency_days, frequency, monetary_total, avg_order_value, tenure_days, distinct_products, country
- **Target**: Binary (1 = repeat purchase within 90 days, 0 = no repeat purchase)
- **Temporal Validation**: Features extracted before cutoff, labels after cutoff (no temporal leakage)
- **Train/Test Split**: 80/20 stratified split, disjoint customer IDs
- **Performance**: Test AUC-ROC ~0.77, with calibration by decile

### Metrics Contract

The `models/reactivation_metrics.json` file contains:
- Train/test AUC-ROC and log loss
- Operating threshold and precision/recall/accuracy
- Calibration by decile
- Temporal leakage checks (max_feature_date ≤ cutoff, min_label_date > cutoff)
- Data cleaning statistics
- Class distribution

## Conversion Model

The conversion model trains on synthetic or user-provided interaction data.

### Training Command

```bash
# Activate virtual environment
source .venv/bin/activate

# Generate sample data (optional)
npm run ml:sample-data

# Train from user data
npm run ml:ingest  # Looks for CSVs in data/datasets/
npm run ml:train

# Or train from bundled e-commerce dataset
npm run ml:ingest:userset
npm run ml:train
```

### Model Details

- **Algorithm**: Logistic Regression
- **Features**: price_gap, delivery_gap, category_match, attribute_match_score, product_review_score, buyer_category_affinity, discount_applied
- **Target**: Binary (1 = purchased, 0 = not purchased)
- **Data Sources**: 
  - `data/userset/Ecommerce.csv` (bundled)
  - `data/datasets/*.csv` (user-provided)
- **Performance**: Test AUC-ROC ~0.73

## Model Versioning

Each trained model includes:
- `model_version`: SHA256 hash prefix + ISO timestamp
- `training_snapshot_hash`: SHA256 of training data
- `generated_at`: UTC timestamp

This ensures reproducibility and traceability.

## CI/CD

The GitHub Actions CI workflow trains the reactivation model from scratch on every run to verify reproducibility. The model artifacts are **not** committed to git (they are in `.gitignore`) since they can be reproduced on demand.

## Dependencies

- Python 3.12+
- scikit-learn 1.7.2
- pandas 2.3.1
- numpy 1.26.4
- joblib 1.5.2
- openpyxl 3.1.5 (for Excel file support)

See `ml/requirements.txt` for the complete list.
