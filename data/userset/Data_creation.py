import os
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler, RobustScaler
from sklearn.feature_selection import f_classif, chi2, SelectKBest
from sklearn.decomposition import PCA
from sklearn.cluster import KMeans
from sklearn.metrics import accuracy_score, classification_report, roc_auc_score
from xgboost import XGBClassifier

# TensorFlow / Keras Setup
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"  # Suppress info logs
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers

# Set random seed for complete reproducibility
np.random.seed(42)
tf.random.set_seed(42)
N_SAMPLES = 10000

print("="*80)
print("STEP 1: GENERATING CALIBRATED 10K E-COMMERCE DATASET")
print("="*80)

# -------------------------------------------------------------------------
# 1. SYNTHETIC DATA GENERATION
# -------------------------------------------------------------------------
user_ids = [f"usr_{i+1:05d}" for i in range(N_SAMPLES)]
ages = np.random.randint(18, 66, size=N_SAMPLES)
genders = np.random.choice([0, 1], size=N_SAMPLES, p=[0.48, 0.52])
annual_incomes = np.random.uniform(18000, 150000, size=N_SAMPLES)
device_mobiles = np.random.choice([0, 1], size=N_SAMPLES, p=[0.35, 0.65])
traffic_sources = np.random.choice([1, 2, 3, 4], size=N_SAMPLES, p=[0.3, 0.2, 0.25, 0.25])
product_categories = np.random.choice([0, 1, 2, 3], size=N_SAMPLES)

session_durations = np.random.exponential(scale=180, size=N_SAMPLES).clip(12.5, 900.0)
time_spent_deviations = session_durations - np.mean(session_durations)
pages_viewed = np.random.poisson(lam=4, size=N_SAMPLES).clip(1, 15)

basket_clicks = np.random.choice([0, 1], size=N_SAMPLES, p=[0.6, 0.4])
cart_items = np.where(basket_clicks == 1, np.random.choice([1, 2, 3, 4], size=N_SAMPLES, p=[0.5, 0.3, 0.15, 0.05]), 0)
cart_values = np.where(cart_items > 0, np.random.uniform(15.0, 250.0, size=N_SAMPLES), 0.0)

scrolled_reviews = np.random.choice([0, 1], size=N_SAMPLES, p=[0.55, 0.45])
checked_delivery = np.random.choice([0, 1], size=N_SAMPLES, p=[0.6, 0.4])
saw_checkout = np.where(cart_items > 0, np.random.choice([0, 1], size=N_SAMPLES, p=[0.3, 0.7]), 0)

sign_in = np.random.choice([0, 1], size=N_SAMPLES, p=[0.4, 0.6])
is_returning = np.where(sign_in == 1, np.random.choice([0, 1], size=N_SAMPLES, p=[0.2, 0.8]), 0)
lifetime_purchases = np.where(is_returning == 1, np.random.poisson(lam=3, size=N_SAMPLES).clip(1, 12), 0)
customer_cvrs = np.where(is_returning == 1, np.random.uniform(0.02, 0.25, size=N_SAMPLES), 0.0)

days_since_last_discount = []
for i in range(N_SAMPLES):
    if is_returning[i] == 0 or lifetime_purchases[i] == 0:
        days_since_last_discount.append(int(np.random.uniform(30, 365)))
    else:
        days_since_last_discount.append(int(np.random.exponential(scale=20) % 90 + 1))

days_since_last_discount = np.array(days_since_last_discount)
previous_sentiments = np.random.choice([0, 1, 2], size=N_SAMPLES, p=[0.15, 0.60, 0.25])
social_channels = np.random.choice([0, 1, 2, 3, 4], size=N_SAMPLES, p=[0.3, 0.3, 0.2, 0.1, 0.1])

# Target decision rule calibrated with Gaussian noise for ~76% accuracy
discount_logit = (
    0.45 * (cart_values > 40).astype(int) +
    0.65 * scrolled_reviews +
    0.60 * checked_delivery -
    0.50 * (annual_incomes > 85000).astype(int) +
    0.40 * (days_since_last_discount > 50).astype(int) -
    0.55 * (lifetime_purchases > 4).astype(int) +
    np.random.normal(0, 1.35, size=N_SAMPLES)
)
should_receive_discount = (discount_logit > 0.15).astype(int)

df = pd.DataFrame({
    'user_id': user_ids,
    'age': ages,
    'gender': genders,
    'annual_income': annual_incomes,
    'device_mobile': device_mobiles,
    'traffic_source': traffic_sources,
    'product_category': product_categories,
    'current_session_duration_sec': session_durations,
    'time_spent_deviation': time_spent_deviations,
    'pages_viewed': pages_viewed,
    'basket_icon_click': basket_clicks,
    'cart_items_count_this_session': cart_items,
    'cart_total_value': cart_values,
    'scrolled_to_reviews': scrolled_reviews,
    'checked_delivery_pdp': checked_delivery,
    'saw_checkout': saw_checkout,
    'sign_in': sign_in,
    'is_returning_user': is_returning,
    'lifetime_purchases_count': lifetime_purchases,
    'customer_conversion_rate': customer_cvrs,
    'days_since_last_discount': days_since_last_discount,
    'previous_review_sentiment': previous_sentiments,
    'social_channels_followed_count': social_channels,
    'should_receive_discount': should_receive_discount
})

csv_filename = 'ecommerce_session_dataset_10k.csv'
df.to_csv(csv_filename, index=False)
print(f"✅ Saved: '{csv_filename}' ({df.shape[0]} rows, {df.shape[1]} cols)\n")