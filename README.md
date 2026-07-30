# AI-TERM-PROJECT-Hypertension

Hypertension risk prediction for APT3010A — a Decision Tree Classifier trained on the 2015 Kenya STEPS survey (Kenya National Bureau of Statistics + Ministry of Health, with WHO), served behind a small Flask API.

## What this predicts

Given a person's age, sex, demographics, lifestyle habits, and body measurements — **not** a blood pressure reading — the model flags hypertension risk. It is a screening tool, not a diagnostic replacement for an actual BP measurement.

## Repo structure

```
data/
├── kenya_steps_dataset.csv     # raw survey export, 4,500 rows, 323 columns (cryptic codes)
└── datasetCodebook.xml         # DDI codebook mapping raw codes to readable variable names

backend/
├── app.py                      # Flask routes: /api/health, /api/fields, /api/predict
├── model_loader.py              # loads model.pkl, feature_names.json, class_names.json, encoders.json
├── predictor.py                  # form validation, feature encoding, prediction, decision-path explanation
├── requirements.txt
├── Procfile
├── training/
│   └── train_model.py          # reproduces the full cleaning -> feature engineering -> training pipeline
└── artifacts/
    ├── model.pkl                # trained DecisionTreeClassifier (max_depth=5)
    ├── feature_names.json        # 17 model input columns, in order
    ├── class_names.json          # {"0": "No Hypertension", "1": "Hypertension"}
    └── encoders.json             # category -> integer code mappings, matching training exactly
```

## Running locally

```
cd backend
venv\Scripts\python.exe app.py
```

Server starts at `http://127.0.0.1:5001`. `GET /api/health` and `GET /api/fields` are browsable directly; `POST /api/predict` needs a JSON body (see below).

To retrain from scratch:
```
cd backend/training
venv\Scripts\python.exe train_model.py
```

## API

**`GET /api/fields`** — the 15 raw inputs the form needs (age, sex, residence, wealth quintile, education level, smoking, alcohol, diet frequency, activity, sitting hours, height, weight, waist circumference). BMI and the "high sedentary time" flag are *not* asked for — the backend computes both from the raw inputs, exactly like the training notebook does.

**`POST /api/predict`** — send all 15 fields as a flat JSON object keyed by each field's `key` from `/api/fields`. Returns `diagnosis` ("Hypertension" / "No Hypertension"), `confidence`, both class `probabilities`, and `explanation` — the exact decision-tree nodes the input passed through, in order.

**`GET /api/health`** — `{"status": "ok", "model_loaded": true}`.

## Model details

- Algorithm: `sklearn.tree.DecisionTreeClassifier`, `max_depth=5`, `class_weight="balanced"` (tuned against overfitting — unlimited depth reaches 85.1% train accuracy but only 60.3% test accuracy)
- Test accuracy: 69.7% | Precision: 46.2% | Recall: 56.0% | F1: 0.506
- Class balance: 72.2% No Hypertension / 27.8% Hypertension (real prevalence, not synthetic)
- Target defined by the clinical threshold (systolic ≥140 OR diastolic ≥90 mmHg, averaged over 3 readings); raw BP readings are dropped from the feature set after deriving the target to avoid data leakage
- Full methodology, cleaning decisions, and defense Q&A live in the team's `Group Work APT 3010.docx` / `Hypertension Defense QA.docx`
