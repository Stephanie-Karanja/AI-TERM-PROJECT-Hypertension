export interface FieldMetadata {
  key: string;
  label: string;
  type: 'select' | 'number';
  options?: string[];
}

export interface PredictionPayload {
  age_in_single_years: number;
  sex: string;
  residence: string;
  wealth: string;
  education_level: string;
  currently_smoking: string;
  ever_consumed_alcohol: string;
  days_per_week_consuming_fruit: number;
  days_per_week_consuming_vegetables: number;
  days_per_week_soda_is_consumed: number;
  days_per_week_walking_or_cycling: number;
  hours_spent_on_sitting_or_reclining_per_day: number;
  height: number;
  weight: number;
  waist_circumference: number;
}

export interface DecisionStep {
  feature: string;
  value: number;
  rule: string;
}

export interface ClassProbability {
  label: string;
  probability: number;
}

export interface PredictionResult {
  diagnosis: string;
  confidence: number;
  probabilities: ClassProbability[];
  explanation: {
    path: DecisionStep[];
    summary: string;
  };
}

export interface HealthCheckResult {
  status: string;
  model_loaded: boolean;
}

const BASE_URL = 'http://localhost:5001/api';

export async function checkBackendHealth(): Promise<HealthCheckResult> {
  const response = await fetch(`${BASE_URL}/health`);
  if (!response.ok) {
    throw new Error('Backend health check failed');
  }
  return response.json();
}

export async function getFormFields(): Promise<FieldMetadata[]> {
  const response = await fetch(`${BASE_URL}/fields`);
  if (!response.ok) {
    throw new Error('Failed to fetch form fields metadata');
  }
  const data = await response.json();
  return data.fields;
}

export async function predictHypertension(payload: PredictionPayload): Promise<PredictionResult> {
  const response = await fetch(`${BASE_URL}/predict`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown server error' }));
    throw new Error(errorData.error || 'Prediction request failed');
  }

  return response.json();
}
