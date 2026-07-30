import json
import os
import re
import xml.etree.ElementTree as ET

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.tree import DecisionTreeClassifier

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "..", "artifacts")
CSV_PATH = os.path.join(DATA_DIR, "kenya_steps_dataset.csv")
CODEBOOK_PATH = os.path.join(DATA_DIR, "datasetCodebook.xml")

SELECTED_COLUMNS = [
    "Age_in_single_years", "Sex", "residence", "wealth", "education_level",
    "Currently_smoking", "ever_consumed_alcohol",
    "days_per_week_consuming_fruit", "days_per_week_consuming_vegetables", "days_per_week_soda_is_consumed",
    "days_per_week_walking_or_cycling", "hours_spent_on_sitting_or_reclining_per_day",
    "height", "weight", "waist_circumference",
    "First_systolic_reading", "first_diastolic_reading",
    "second_systolic_reading", "second_diastolic_reading",
    "third_systolic_reading", "third_diastolic_reading",
]
CONTINUOUS_COLUMNS = [
    "height", "weight", "waist_circumference",
    "First_systolic_reading", "first_diastolic_reading",
    "second_systolic_reading", "second_diastolic_reading",
    "third_systolic_reading", "third_diastolic_reading",
    "days_per_week_consuming_fruit", "days_per_week_consuming_vegetables", "days_per_week_soda_is_consumed",
    "days_per_week_walking_or_cycling", "hours_spent_on_sitting_or_reclining_per_day",
]
CATEGORICAL_COLUMNS = ["Sex", "residence", "wealth", "education_level", "Currently_smoking", "ever_consumed_alcohol"]
PHYSICAL_COLUMNS = ["height", "weight", "waist_circumference"]
SENTINEL_THRESHOLD = 888
LEAKAGE_COLUMNS = [
    "First_systolic_reading", "first_diastolic_reading",
    "second_systolic_reading", "second_diastolic_reading",
    "third_systolic_reading", "third_diastolic_reading",
    "Average_systolic", "Average_diastolic",
]


def load_and_rename() -> pd.DataFrame:
    df = pd.read_csv(CSV_PATH, low_memory=False)
    tree = ET.parse(CODEBOOK_PATH)
    root = tree.getroot()
    rename_dict = {}
    for var in root.iter():
        if not var.tag.endswith("var"):
            continue
        old_name = var.attrib.get("name")
        if old_name is None:
            continue
        new_name = None
        for child in var:
            if child.tag.endswith("labl") and child.text:
                new_name = child.text.strip()
                break
        if new_name:
            new_name = re.sub(r"[^\w\s]", "", new_name).replace(" ", "_")
            rename_dict[old_name] = new_name
    return df.rename(columns=rename_dict)


def select_and_dedupe(df: pd.DataFrame) -> pd.DataFrame:
    hdf = df.loc[:, ~df.columns.duplicated()]
    return hdf[[c for c in SELECTED_COLUMNS if c in hdf.columns]].copy()


def impute_missing(hdf: pd.DataFrame) -> pd.DataFrame:
    for col in CONTINUOUS_COLUMNS:
        if hdf[col].isnull().any():
            hdf[col] = hdf[col].fillna(hdf[col].median())
    for col in CATEGORICAL_COLUMNS:
        if hdf[col].isnull().any():
            hdf[col] = hdf[col].fillna(hdf[col].mode()[0])
    return hdf


def fix_sentinel_values(hdf: pd.DataFrame) -> pd.DataFrame:
    for col in PHYSICAL_COLUMNS:
        hdf.loc[hdf[col] >= SENTINEL_THRESHOLD, col] = np.nan
    for col in PHYSICAL_COLUMNS:
        if hdf[col].isnull().any():
            hdf[col] = hdf[col].fillna(hdf[col].median())
    return hdf


def engineer_features(hdf: pd.DataFrame) -> pd.DataFrame:
    hdf["BMI"] = hdf["weight"] / ((hdf["height"] / 100) ** 2)
    hdf["Average_systolic"] = (
        hdf["First_systolic_reading"] + hdf["second_systolic_reading"] + hdf["third_systolic_reading"]
    ) / 3
    hdf["Average_diastolic"] = (
        hdf["first_diastolic_reading"] + hdf["second_diastolic_reading"] + hdf["third_diastolic_reading"]
    ) / 3
    hdf["High_sedentary_time"] = (hdf["hours_spent_on_sitting_or_reclining_per_day"] >= 6).astype(int)
    return hdf


def derive_target_and_drop_leakage(hdf: pd.DataFrame) -> pd.DataFrame:
    hdf["Hypertension"] = ((hdf["Average_systolic"] >= 140) | (hdf["Average_diastolic"] >= 90)).astype(int)
    return hdf.drop(columns=LEAKAGE_COLUMNS)


def encode_categoricals(X: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    encoders = {}
    for column in X.select_dtypes(include="object").columns:
        encoder = LabelEncoder()
        X[column] = encoder.fit_transform(X[column])
        encoders[column] = {label: int(code) for code, label in enumerate(encoder.classes_)}
    return X, encoders


def tune_max_depth(X_train, y_train, X_test, y_test) -> None:
    for depth in [3, 4, 5, 6, 8, None]:
        candidate = DecisionTreeClassifier(
            max_depth=depth, min_samples_split=10, min_samples_leaf=5, class_weight="balanced", random_state=42,
        )
        candidate.fit(X_train, y_train)
        print(f"depth={depth}: train_acc={candidate.score(X_train, y_train):.3f} test_acc={candidate.score(X_test, y_test):.3f}")


def train_final_model(X_train, y_train) -> DecisionTreeClassifier:
    model = DecisionTreeClassifier(
        max_depth=5, min_samples_split=10, min_samples_leaf=5, class_weight="balanced", random_state=42,
    )
    model.fit(X_train, y_train)
    return model


def report_evaluation(model, X_test, y_test) -> None:
    y_pred = model.predict(X_test)
    print("accuracy:", round(accuracy_score(y_test, y_pred), 3))
    print("precision:", round(precision_score(y_test, y_pred), 3))
    print("recall:", round(recall_score(y_test, y_pred), 3))
    print("f1:", round(f1_score(y_test, y_pred), 3))
    print("confusion matrix:\n", confusion_matrix(y_test, y_pred))
    importances = pd.Series(model.feature_importances_, index=X_test.columns).sort_values(ascending=False)
    print("feature importances:\n", importances.round(3))


def save_artifacts(model, feature_names: list[str], encoders: dict) -> None:
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    joblib.dump(model, os.path.join(ARTIFACTS_DIR, "model.pkl"))
    with open(os.path.join(ARTIFACTS_DIR, "feature_names.json"), "w") as f:
        json.dump(feature_names, f, indent=2)
    with open(os.path.join(ARTIFACTS_DIR, "class_names.json"), "w") as f:
        json.dump({"0": "No Hypertension", "1": "Hypertension"}, f, indent=2)
    with open(os.path.join(ARTIFACTS_DIR, "encoders.json"), "w") as f:
        json.dump(encoders, f, indent=2)
    print("\nArtifacts saved to", ARTIFACTS_DIR)


def main() -> None:
    df = load_and_rename()
    hdf = select_and_dedupe(df)
    hdf = impute_missing(hdf)
    hdf = fix_sentinel_values(hdf)
    hdf = engineer_features(hdf)
    hdf = derive_target_and_drop_leakage(hdf)

    X = hdf.drop(columns=["Hypertension"])
    y = hdf["Hypertension"]
    X, encoders = encode_categoricals(X)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    print("Baseline (always predict majority class) accuracy:", round((y_test == 0).mean(), 3))
    tune_max_depth(X_train, y_train, X_test, y_test)

    model = train_final_model(X_train, y_train)
    report_evaluation(model, X_test, y_test)
    save_artifacts(model, list(X.columns), encoders)


if __name__ == "__main__":
    main()
