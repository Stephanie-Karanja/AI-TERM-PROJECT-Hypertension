import json
import os
from typing import Optional

import joblib
from sklearn.tree import DecisionTreeClassifier

ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
MODEL_PATH = os.path.join(ARTIFACTS_DIR, "model.pkl")
FEATURE_NAMES_PATH = os.path.join(ARTIFACTS_DIR, "feature_names.json")
CLASS_NAMES_PATH = os.path.join(ARTIFACTS_DIR, "class_names.json")
ENCODERS_PATH = os.path.join(ARTIFACTS_DIR, "encoders.json")


def artifacts_exist() -> bool:
    return (
        os.path.exists(MODEL_PATH)
        and os.path.exists(FEATURE_NAMES_PATH)
        and os.path.exists(CLASS_NAMES_PATH)
        and os.path.exists(ENCODERS_PATH)
    )


def load_model() -> Optional[DecisionTreeClassifier]:
    if not os.path.exists(MODEL_PATH):
        return None
    return joblib.load(MODEL_PATH)


def load_feature_names() -> list[str]:
    with open(FEATURE_NAMES_PATH) as f:
        return json.load(f)


def load_class_names() -> dict[str, str]:
    with open(CLASS_NAMES_PATH) as f:
        return json.load(f)


def load_encoders() -> dict[str, dict[str, int]]:
    with open(ENCODERS_PATH) as f:
        return json.load(f)
