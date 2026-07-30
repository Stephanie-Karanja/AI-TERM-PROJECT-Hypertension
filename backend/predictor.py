from typing import Any, Optional

import pandas as pd

DERIVED_FEATURES = {"BMI", "High_sedentary_time"}
YES_NO_TO_CODE = {"yes": 1, "no": 2}

CATEGORICAL_OPTIONS = {
    "sex": ["Male", "Female"],
    "residence": ["Urban", "Rural"],
    "wealth": ["Poorest", "Second", "Middle", "Fourth", "Richest"],
    "education_level": ["No formal schooling", "Primary incomplete", "Primary complete", "Secondary and above"],
    "currently_smoking": ["Yes", "No"],
    "ever_consumed_alcohol": ["Yes", "No"],
}
FRIENDLY_TO_RAW_LABEL = {
    "wealth": {
        "Poorest": "1 Poorest", "Second": "2 Second", "Middle": "3 Middle",
        "Fourth": "4 Fourth", "Richest": "5 Richest",
    },
    "education_level": {
        "No formal schooling": "1 No formal Schooling",
        "Primary incomplete": "2 Primary school incomplete",
        "Primary complete": "3 Primary school  complete",
        "Secondary and above": "4 Secondary school and above",
    },
}
NUMERIC_RANGES = {
    "age_in_single_years": (1, 120),
    "days_per_week_consuming_fruit": (0, 7),
    "days_per_week_consuming_vegetables": (0, 7),
    "days_per_week_soda_is_consumed": (0, 7),
    "days_per_week_walking_or_cycling": (0, 7),
    "hours_spent_on_sitting_or_reclining_per_day": (0, 24),
    "height": (50, 250),
    "weight": (2, 300),
    "waist_circumference": (20, 250),
}


def to_field_key(raw_name: str) -> str:
    return raw_name.strip().lower().replace(" ", "_")


def raw_input_features(feature_names: list[str]) -> list[str]:
    return [name for name in feature_names if name not in DERIVED_FEATURES]


def lookup_case_insensitive(mapping: dict, value: Any) -> Optional[str]:
    target = str(value).strip().lower()
    for key in mapping:
        if key.lower() == target:
            return key
    return None


def encode_value(raw_name: str, value: Any, encoders: dict) -> float:
    if raw_name == "Age_in_single_years":
        return float(value)
    if raw_name == "Sex":
        return float(encoders["Sex"][lookup_case_insensitive(encoders["Sex"], value)])
    if raw_name == "residence":
        return float(encoders["residence"][lookup_case_insensitive(encoders["residence"], value)])
    if raw_name == "wealth":
        raw_label = FRIENDLY_TO_RAW_LABEL["wealth"][lookup_case_insensitive(FRIENDLY_TO_RAW_LABEL["wealth"], value)]
        return float(encoders["wealth"][raw_label])
    if raw_name == "education_level":
        raw_label = FRIENDLY_TO_RAW_LABEL["education_level"][lookup_case_insensitive(FRIENDLY_TO_RAW_LABEL["education_level"], value)]
        return float(encoders["education_level"][raw_label])
    if raw_name in ("Currently_smoking", "ever_consumed_alcohol"):
        return float(YES_NO_TO_CODE[str(value).strip().lower()])
    return float(value)


def build_feature_vector(form_data: dict, feature_names: list[str], encoders: dict) -> list[float]:
    height = float(form_data["height"])
    weight = float(form_data["weight"])
    hours_sitting = float(form_data["hours_spent_on_sitting_or_reclining_per_day"])
    computed = {
        "BMI": weight / ((height / 100) ** 2),
        "High_sedentary_time": 1.0 if hours_sitting >= 6 else 0.0,
    }
    vector = []
    for raw_name in feature_names:
        if raw_name in computed:
            vector.append(computed[raw_name])
        else:
            key = to_field_key(raw_name)
            vector.append(encode_value(raw_name, form_data[key], encoders))
    return vector


def validate_missing_fields(form_data: dict, feature_names: list[str]) -> Optional[str]:
    field_keys = [to_field_key(name) for name in raw_input_features(feature_names)]
    missing = [key for key in field_keys if key not in form_data]
    if missing:
        return f"Missing required fields: {missing}"
    return None


def validate_categorical_fields(form_data: dict) -> Optional[str]:
    for key, options in CATEGORICAL_OPTIONS.items():
        value = str(form_data[key]).strip().lower()
        if value not in [o.lower() for o in options]:
            return f"'{key}' must be one of {options}"
    return None


def validate_numeric_fields(form_data: dict) -> Optional[str]:
    for key, (lo, hi) in NUMERIC_RANGES.items():
        value = form_data[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not (lo <= value <= hi):
            return f"'{key}' must be a number between {lo} and {hi}"
    return None


def validate_form(form_data: dict, feature_names: list[str]) -> Optional[str]:
    missing_error = validate_missing_fields(form_data, feature_names)
    if missing_error is not None:
        return missing_error
    categorical_error = validate_categorical_fields(form_data)
    if categorical_error is not None:
        return categorical_error
    return validate_numeric_fields(form_data)


def to_model_input(feature_vector: list[float], feature_names: list[str]) -> pd.DataFrame:
    return pd.DataFrame([feature_vector], columns=feature_names)


def class_names_by_model_order(class_names: dict, model: Any) -> list[str]:
    return [class_names[str(model_class)] for model_class in model.classes_]


def predict(model: Any, feature_vector: list[float], feature_names: list[str], class_names: dict) -> dict:
    model_input = to_model_input(feature_vector, feature_names)
    probabilities = model.predict_proba(model_input)[0]
    labels = class_names_by_model_order(class_names, model)
    ranked = sorted(zip(labels, probabilities), key=lambda pair: pair[1], reverse=True)
    diagnosis, confidence = ranked[0]
    probabilities_out = [{"label": label, "probability": round(float(prob), 4)} for label, prob in ranked]
    return {"diagnosis": diagnosis, "confidence": round(float(confidence), 4), "probabilities": probabilities_out}


def describe_node(model: Any, feature_vector: list[float], feature_names: list[str], node_id: int) -> dict:
    feature_index = model.tree_.feature[node_id]
    threshold = model.tree_.threshold[node_id]
    feature_name = feature_names[feature_index]
    value = feature_vector[feature_index]
    comparison = "<=" if value <= threshold else ">"
    rule = f"{feature_name} {comparison} {threshold:.2f}"
    return {"feature": feature_name, "value": value, "rule": rule}


def get_explanation(model: Any, feature_vector: list[float], feature_names: list[str]) -> dict:
    model_input = to_model_input(feature_vector, feature_names)
    node_indicator = model.decision_path(model_input)
    node_path = node_indicator.indices
    path_steps = [
        describe_node(model, feature_vector, feature_names, node_id)
        for node_id in node_path
        if model.tree_.feature[node_id] >= 0
    ]
    return {"path": path_steps, "summary": build_summary(path_steps)}


def build_summary(path_steps: list[dict]) -> str:
    if not path_steps:
        return "Diagnosis driven by the default prediction (no splits evaluated)."
    top_features = [step["feature"] for step in path_steps[:2]]
    return f"Diagnosis driven primarily by {' and '.join(top_features)}."


def describe_field(raw_name: str) -> dict:
    key = to_field_key(raw_name)
    if key in CATEGORICAL_OPTIONS:
        return {"key": key, "label": raw_name, "type": "select", "options": CATEGORICAL_OPTIONS[key]}
    return {"key": key, "label": raw_name, "type": "number"}


def build_field_metadata(feature_names: list[str]) -> list[dict]:
    return [describe_field(name) for name in raw_input_features(feature_names)]
