from flask import Flask, jsonify, request
from flask_cors import CORS

from model_loader import artifacts_exist, load_class_names, load_encoders, load_feature_names, load_model
from predictor import build_feature_vector, build_field_metadata, get_explanation, predict, validate_form

app = Flask(__name__)
CORS(app)

MODEL = load_model() if artifacts_exist() else None
FEATURE_NAMES = load_feature_names() if artifacts_exist() else []
CLASS_NAMES = load_class_names() if artifacts_exist() else {}
ENCODERS = load_encoders() if artifacts_exist() else {}


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "model_loaded": MODEL is not None})


@app.route("/api/fields", methods=["GET"])
def fields():
    return jsonify({"fields": build_field_metadata(FEATURE_NAMES)})


@app.route("/api/predict", methods=["POST"])
def predict_route():
    if MODEL is None:
        return jsonify({"error": "Model not loaded"}), 503

    body = request.get_json(silent=True)
    if not body or not isinstance(body, dict):
        return jsonify({"error": "Request must include a JSON object of form fields"}), 400

    validation_error = validate_form(body, FEATURE_NAMES)
    if validation_error is not None:
        return jsonify({"error": validation_error}), 400

    feature_vector = build_feature_vector(body, FEATURE_NAMES, ENCODERS)
    result = predict(MODEL, feature_vector, FEATURE_NAMES, CLASS_NAMES)
    explanation = get_explanation(MODEL, feature_vector, FEATURE_NAMES)

    return jsonify(
        {
            "diagnosis": result["diagnosis"],
            "confidence": result["confidence"],
            "explanation": explanation,
            "probabilities": result["probabilities"],
        }
    )


if __name__ == "__main__":
    app.run(debug=True, port=5001)
