import { useState, useEffect } from 'react';
import { 
  Heart, 
  Activity, 
  User, 
  Coffee, 
  Scale, 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ShieldAlert, 
  HeartHandshake, 
  Sparkles,
  Check
} from 'lucide-react';
import { 
  checkBackendHealth, 
  getFormFields, 
  predictHypertension
} from './services/api';
import type { 
  FieldMetadata, 
  PredictionPayload, 
  PredictionResult 
} from './services/api';

const DEFAULT_FORM_DATA: PredictionPayload = {
  age_in_single_years: 45,
  sex: 'Male',
  residence: 'Urban',
  wealth: 'Middle',
  education_level: 'Secondary and above',
  currently_smoking: 'No',
  ever_consumed_alcohol: 'No',
  days_per_week_consuming_fruit: 3,
  days_per_week_consuming_vegetables: 4,
  days_per_week_soda_is_consumed: 1,
  days_per_week_walking_or_cycling: 4,
  hours_spent_on_sitting_or_reclining_per_day: 5,
  height: 170,
  weight: 72,
  waist_circumference: 88,
};

const STEPS = [
  { id: 'demographics', label: 'Demographics', icon: User },
  { id: 'habits', label: 'Habits', icon: Coffee },
  { id: 'measurements', label: 'Measurements', icon: Scale },
];

export default function App() {
  const [screen, setScreen] = useState<'welcome' | 'wizard' | 'results' | 'loading'>('welcome');
  const [backendConnected, setBackendConnected] = useState<boolean>(false);
  const [loadingMsg, setLoadingMsg] = useState<string>('');
  const [fieldsMetadata, setFieldsMetadata] = useState<FieldMetadata[]>([]);
  const [formData, setFormData] = useState<PredictionPayload>(DEFAULT_FORM_DATA);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [predictionResult, setPredictionResult] = useState<PredictionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize and check health on mount
  useEffect(() => {
    async function checkHealth() {
      try {
        const health = await checkBackendHealth();
        if (health.status === 'ok' && health.model_loaded) {
          setBackendConnected(true);
          const fields = await getFormFields();
          setFieldsMetadata(fields);
        } else {
          setBackendConnected(false);
        }
      } catch (err) {
        setBackendConnected(false);
        console.error('Backend connection check failed:', err);
      }
    }
    checkHealth();
  }, []);

  // Validation ranges based on backend restrictions
  const validateField = (key: string, value: any): string => {
    if (value === undefined || value === null || value === '') {
      return 'This field is required';
    }

    const numVal = Number(value);
    switch (key) {
      case 'age_in_single_years':
        if (isNaN(numVal) || numVal < 1 || numVal > 120) return 'Age must be between 1 and 120';
        break;
      case 'days_per_week_consuming_fruit':
      case 'days_per_week_consuming_vegetables':
      case 'days_per_week_soda_is_consumed':
      case 'days_per_week_walking_or_cycling':
        if (isNaN(numVal) || numVal < 0 || numVal > 7) return 'Days must be between 0 and 7';
        break;
      case 'hours_spent_on_sitting_or_reclining_per_day':
        if (isNaN(numVal) || numVal < 0 || numVal > 24) return 'Hours must be between 0 and 24';
        break;
      case 'height':
        if (isNaN(numVal) || numVal < 50 || numVal > 250) return 'Height must be between 50 and 250 cm';
        break;
      case 'weight':
        if (isNaN(numVal) || numVal < 2 || numVal > 300) return 'Weight must be between 2 and 300 kg';
        break;
      case 'waist_circumference':
        if (isNaN(numVal) || numVal < 20 || numVal > 250) return 'Waist circumference must be between 20 and 250 cm';
        break;
      default:
        break;
    }
    return '';
  };

  const handleInputChange = (key: string, value: string | number) => {
    const updatedValue = typeof value === 'string' && !isNaN(Number(value)) && value.trim() !== '' ? Number(value) : value;
    
    setFormData(prev => ({
      ...prev,
      [key]: updatedValue,
    }));

    const error = validateField(key, updatedValue);
    setErrors(prev => ({
      ...prev,
      [key]: error,
    }));
  };

  // Auto-calculated fields
  const calculateBMI = () => {
    const { height, weight } = formData;
    if (!height || !weight) return null;
    const bmiVal = weight / ((height / 100) ** 2);
    return parseFloat(bmiVal.toFixed(1));
  };

  const getBMICategory = (bmi: number) => {
    if (bmi < 18.5) return { label: 'Underweight', class: 'teal' };
    if (bmi < 25) return { label: 'Normal Weight', class: 'teal' };
    if (bmi < 30) return { label: 'Overweight', class: 'orange' };
    return { label: 'Obese', class: 'red' };
  };

  const isHighSedentary = () => {
    return formData.hours_spent_on_sitting_or_reclining_per_day >= 6;
  };

  // Get fields matching the current wizard step
  const getStepFieldKeys = (stepIndex: number): string[] => {
    if (stepIndex === 0) {
      return ['age_in_single_years', 'sex', 'residence', 'wealth', 'education_level'];
    } else if (stepIndex === 1) {
      return [
        'currently_smoking', 
        'ever_consumed_alcohol', 
        'days_per_week_consuming_fruit', 
        'days_per_week_consuming_vegetables', 
        'days_per_week_soda_is_consumed'
      ];
    } else {
      return [
        'days_per_week_walking_or_cycling', 
        'hours_spent_on_sitting_or_reclining_per_day', 
        'height', 
        'weight', 
        'waist_circumference'
      ];
    }
  };

  const handleNextStep = () => {
    const keys = getStepFieldKeys(currentStep);
    const stepErrors: Record<string, string> = {};
    let hasError = false;

    keys.forEach(key => {
      const error = validateField(key, formData[key as keyof PredictionPayload]);
      if (error) {
        stepErrors[key] = error;
        hasError = true;
      }
    });

    setErrors(prev => ({ ...prev, ...stepErrors }));

    if (!hasError) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handlePrevStep = () => {
    setCurrentStep(prev => prev - 1);
  };

  const handleSubmit = async () => {
    // Validate final step
    const keys = getStepFieldKeys(2);
    const stepErrors: Record<string, string> = {};
    let hasError = false;

    keys.forEach(key => {
      const error = validateField(key, formData[key as keyof PredictionPayload]);
      if (error) {
        stepErrors[key] = error;
        hasError = true;
      }
    });

    setErrors(prev => ({ ...prev, ...stepErrors }));

    if (hasError) return;

    setErrorMsg(null);
    setScreen('loading');
    setLoadingMsg('Analyzing health parameters with Decision Tree...');

    try {
      const result = await predictHypertension(formData);
      setPredictionResult(result);
      // Wait slightly for natural visual feedback
      setTimeout(() => {
        setScreen('results');
      }, 800);
    } catch (err: any) {
      setScreen('wizard');
      setErrorMsg(err.message || 'Prediction failed. Please check backend connection.');
    }
  };

  // Convert raw snake case backend names to friendly labels
  const getFriendlyFeatureName = (rawName: string) => {
    const mapping: Record<string, string> = {
      'Age_in_single_years': 'Patient Age',
      'Sex': 'Sex',
      'residence': 'Residence Type',
      'wealth': 'Wealth Index',
      'education_level': 'Education Level',
      'Currently_smoking': 'Smoking Status',
      'ever_consumed_alcohol': 'Alcohol consumption',
      'days_per_week_consuming_fruit': 'Fruit Intake Days',
      'days_per_week_consuming_vegetables': 'Vegetables Intake Days',
      'days_per_week_soda_is_consumed': 'Soda Consumed Days',
      'days_per_week_walking_or_cycling': 'Active Exercise Days',
      'hours_spent_on_sitting_or_reclining_per_day': 'Daily Sedentary Time',
      'height': 'Height',
      'weight': 'Weight',
      'waist_circumference': 'Waist Circumference',
      'BMI': 'Calculated BMI',
      'High_sedentary_time': 'High Sedentary Status',
    };
    return mapping[rawName] || rawName.replace(/_/g, ' ');
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-logo">
            <Heart size={24} fill="white" />
          </div>
          <div className="brand-name">
            <h1>CardioTree AI</h1>
            <p>Hypertension Risk Decision Engine</p>
          </div>
        </div>
        <div className={`status-badge ${!backendConnected ? 'error' : ''}`}>
          <div className="pulse-dot" style={{
            width: '8px', 
            height: '8px', 
            borderRadius: '50%', 
            background: backendConnected ? 'var(--success)' : 'var(--danger)',
            boxShadow: `0 0 8px ${backendConnected ? 'var(--success)' : 'var(--danger)'}`
          }} />
          <span>{backendConnected ? 'API Diagnostics Active' : 'API Connection Required'}</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="glass-card animate-fade-in-up">
        
        {/* Welcome Screen */}
        {screen === 'welcome' && (
          <div className="hero-grid">
            <div className="hero-text">
              <h2>Predict Hypertension Risk <span>Intelligently</span></h2>
              <p>
                An interactive clinical assistant evaluating hypertension risk using a trained Decision Tree model. Submit demographic, habit, and biometric data to analyze risk levels and trace decision splits.
              </p>
              
              <div className="hero-features">
                <div className="feature-item">
                  <div className="feature-icon-wrapper">
                    <Activity size={18} />
                  </div>
                  <div>
                    <h4>Decision Tree Trace</h4>
                    <p>Explainable AI paths showing node boundaries.</p>
                  </div>
                </div>
                <div className="feature-item">
                  <div className="feature-icon-wrapper">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h4>Live Calculations</h4>
                    <p>Dynamic BMI and sedentary time metrics.</p>
                  </div>
                </div>
              </div>

              {backendConnected ? (
                <button className="btn-primary" onClick={() => setScreen('wizard')}>
                  Begin Risk Assessment <ArrowRight size={18} />
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <p style={{ color: 'var(--danger)', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={16} /> Cannot proceed: Please verify the Python Flask backend is running on port 5001.
                  </p>
                  <button className="btn-secondary" style={{ width: 'fit-content' }} onClick={() => window.location.reload()}>
                    <RefreshCw size={16} /> Reconnect
                  </button>
                </div>
              )}
            </div>

            <div className="hero-graphics">
              <div className="pulse-circle">
                <Heart size={64} className="heart-icon" />
              </div>
            </div>
          </div>
        )}

        {/* Loading Screen */}
        {screen === 'loading' && (
          <div className="loading-box">
            <div className="spinner"></div>
            <p style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{loadingMsg}</p>
          </div>
        )}

        {/* Wizard Form Screen */}
        {screen === 'wizard' && (
          <div>
            <div className="wizard-header">
              <div className="wizard-progress">
                <div className="wizard-progress-bar" style={{ width: `${(currentStep / (STEPS.length - 1)) * 100}%` }}></div>
                {STEPS.map((s, idx) => {
                  const StepIcon = s.icon;
                  const isActive = idx === currentStep;
                  const isCompleted = idx < currentStep;
                  return (
                    <div 
                      key={s.id} 
                      className={`progress-step ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                    >
                      {isCompleted ? <Check size={18} /> : <StepIcon size={18} />}
                    </div>
                  );
                })}
              </div>
              <div className="step-label-container">
                {STEPS.map((s, idx) => (
                  <div key={s.id} className={`step-label ${idx === currentStep ? 'active' : ''}`}>
                    {s.label}
                  </div>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div style={{ 
                background: 'rgba(244, 63, 94, 0.1)', 
                border: '1px solid rgba(244, 63, 94, 0.2)', 
                color: 'var(--danger)', 
                padding: '1rem', 
                borderRadius: 'var(--radius-md)', 
                marginBottom: '1.5rem', 
                fontSize: '0.9rem', 
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                <AlertCircle size={18} /> {errorMsg}
              </div>
            )}

            <div className="form-layout">
              {/* Form Input Side */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <h3 className="step-title">
                  {currentStep === 0 && <User size={20} />}
                  {currentStep === 1 && <Coffee size={20} />}
                  {currentStep === 2 && <Scale size={20} />}
                  Step {currentStep + 1}: {STEPS[currentStep].label} Fields
                </h3>

                <div className="form-grid">
                  {fieldsMetadata.length > 0 && getStepFieldKeys(currentStep).map(key => {
                    const field = fieldsMetadata.find(f => f.key === key);
                    if (!field) return null;

                    const value = formData[key as keyof PredictionPayload];
                    const hasError = !!errors[key];

                    return (
                      <div key={field.key} className={`form-group ${field.key === 'education_level' ? 'full-width' : ''}`}>
                        <label htmlFor={field.key}>
                          {getFriendlyFeatureName(field.label)}
                        </label>
                        <div className="input-wrapper">
                          {field.type === 'select' ? (
                            <select
                              id={field.key}
                              value={value}
                              onChange={(e) => handleInputChange(field.key, e.target.value)}
                              className={hasError ? 'input-error' : ''}
                            >
                              {field.options?.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <>
                              <input
                                id={field.key}
                                type="number"
                                placeholder={`Enter ${field.label}`}
                                value={value === '' ? '' : value}
                                onChange={(e) => handleInputChange(field.key, e.target.value === '' ? '' : e.target.value)}
                                className={hasError ? 'input-error' : ''}
                              />
                              {field.key.includes('days') && <span className="input-suffix">days</span>}
                              {field.key === 'age_in_single_years' && <span className="input-suffix">yrs</span>}
                              {field.key.includes('hours') && <span className="input-suffix">hrs</span>}
                              {field.key === 'height' && <span className="input-suffix">cm</span>}
                              {field.key === 'weight' && <span className="input-suffix">kg</span>}
                              {field.key === 'waist_circumference' && <span className="input-suffix">cm</span>}
                            </>
                          )}
                        </div>
                        {hasError && <span className="error-text">{errors[field.key]}</span>}
                      </div>
                    );
                  })}
                </div>

                <div className="form-actions">
                  {currentStep > 0 ? (
                    <button className="btn-secondary" onClick={handlePrevStep}>
                      <ArrowLeft size={16} /> Back
                    </button>
                  ) : (
                    <button className="btn-secondary" onClick={() => setScreen('welcome')}>
                      Cancel
                    </button>
                  )}

                  {currentStep < STEPS.length - 1 ? (
                    <button className="btn-primary" onClick={handleNextStep}>
                      Continue <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button className="btn-primary" onClick={handleSubmit}>
                      Evaluate Risk <CheckCircle2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Real-time Indicator Sidebar */}
              <div className="sidebar-indicator-card">
                <h3>Live Diagnostics</h3>
                
                <div className="indicator-row">
                  <div className="indicator-label">Age Category</div>
                  <div className="indicator-val">
                    {formData.age_in_single_years >= 60 ? 'Senior' : formData.age_in_single_years >= 35 ? 'Middle-Age' : 'Youth'}
                  </div>
                </div>

                <div className="indicator-row">
                  <div className="indicator-label">Dynamic BMI</div>
                  <div className={`indicator-val ${calculateBMI() ? getBMICategory(calculateBMI()!).class : 'teal'}`}>
                    {calculateBMI() ? `${calculateBMI()} (${getBMICategory(calculateBMI()!).label})` : '—'}
                  </div>
                </div>

                <div className="indicator-row">
                  <div className="indicator-label">Sedentary warning</div>
                  <div className={`indicator-val ${isHighSedentary() ? 'red' : 'teal'}`}>
                    {isHighSedentary() ? 'High Risk (≥6h)' : 'Normal'}
                  </div>
                </div>

                <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', borderTop: '1px solid var(--card-border)', paddingTop: '0.75rem' }}>
                  <p>Biometrics are evaluated dynamically prior to model ingestion.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Results Screen */}
        {screen === 'results' && predictionResult && (
          <div className="results-container">
            {/* Header info */}
            <div className="results-header-box">
              {/* Radial Probability Gauge */}
              <div className="radial-gauge-container">
                <div className="radial-gauge">
                  <svg className="radial-svg">
                    <defs>
                      <linearGradient id="gauge-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={predictionResult.diagnosis === 'Hypertension' ? 'var(--danger)' : 'var(--accent)'} />
                        <stop offset="100%" stopColor={predictionResult.diagnosis === 'Hypertension' ? '#ef4444' : '#10b981'} />
                      </linearGradient>
                    </defs>
                    <circle className="radial-bg" cx="100" cy="100" r="90" />
                    <circle 
                      className="radial-fill" 
                      cx="100" 
                      cy="100" 
                      r="90" 
                      style={{ 
                        strokeDashoffset: 565.48 - (565.48 * predictionResult.confidence) 
                      }} 
                    />
                  </svg>
                  <div className="radial-center">
                    <span className="radial-percentage">{Math.round(predictionResult.confidence * 100)}%</span>
                    <span className="radial-label">Confidence</span>
                  </div>
                </div>
              </div>

              {/* Diagnosis text details */}
              <div className="diagnosis-result-box">
                <div className={`diagnosis-badge ${predictionResult.diagnosis === 'Hypertension' ? 'high-risk' : 'low-risk'}`}>
                  {predictionResult.diagnosis === 'Hypertension' ? <ShieldAlert size={16} /> : <HeartHandshake size={16} />}
                  {predictionResult.diagnosis === 'Hypertension' ? 'Risk Alert Triggered' : 'Low Hypertension Risk'}
                </div>
                <h2 className="diagnosis-title">
                  {predictionResult.diagnosis}
                </h2>
                <p className="diagnosis-desc">
                  Based on the decision tree model classification boundaries, your input variables correspond to a diagnosis label of <strong>{predictionResult.diagnosis}</strong>.
                </p>

                {/* Probabilities split bars */}
                <div className="prob-chart">
                  {predictionResult.probabilities.map(prob => {
                    const isHigh = prob.label === 'Hypertension';
                    return (
                      <div key={prob.label} className="prob-row">
                        <div className="prob-labels">
                          <span>{prob.label} Probability</span>
                          <span>{Math.round(prob.probability * 100)}%</span>
                        </div>
                        <div className="prob-bar-bg">
                          <div 
                            className={`prob-bar-fill ${isHigh ? 'red' : 'green'}`} 
                            style={{ width: `${prob.probability * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Visual Decision Tree Explanation */}
            <div className="explanation-section">
              <h3>
                <Activity size={20} /> Explainable Decision Path
              </h3>
              
              <div className="explanation-summary-box">
                <strong>Model Verdict Pathway:</strong> {predictionResult.explanation.summary}
              </div>

              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', margin: '0' }}>
                Below is the step-by-step traversal along nodes of the decision tree model. Light blue boxes show decision splits evaluated to classify your profile:
              </p>

              <div className="flowchart-container">
                {predictionResult.explanation.path.map((step, idx) => (
                  <div 
                    key={idx} 
                    className="flowchart-step"
                    style={{ animationDelay: `${idx * 0.15}s` }}
                  >
                    <div className="step-info">
                      <span className="step-feature">
                        {getFriendlyFeatureName(step.feature)}
                      </span>
                      <span className="step-val-badge">
                        Patient Value: <strong>
                          {step.feature === 'Sex' 
                            ? (step.value === 1 ? 'Male' : 'Female') 
                            : step.feature === 'residence' 
                            ? (step.value === 1 ? 'Urban' : 'Rural')
                            : step.feature === 'BMI'
                            ? step.value.toFixed(1)
                            : step.value
                          }
                        </strong>
                      </span>
                    </div>
                    <div className="step-rule-badge">
                      Node Condition: <code>{step.rule}</code>
                    </div>
                  </div>
                ))}

                <div 
                  className={`flowchart-step`}
                  style={{ 
                    animationDelay: `${predictionResult.explanation.path.length * 0.15}s`,
                    borderColor: predictionResult.diagnosis === 'Hypertension' ? 'rgba(244, 63, 94, 0.3)' : 'rgba(16, 185, 129, 0.3)',
                    background: predictionResult.diagnosis === 'Hypertension' ? 'rgba(244, 63, 94, 0.08)' : 'rgba(16, 185, 129, 0.08)'
                  }}
                >
                  <div className="step-info">
                    <span className="step-feature" style={{ color: predictionResult.diagnosis === 'Hypertension' ? 'var(--danger)' : 'var(--success)' }}>
                      Leaf Node Verdict reached
                    </span>
                    <span className="step-val-badge">
                      Risk Diagnosis Label
                    </span>
                  </div>
                  <div className={`diagnosis-badge ${predictionResult.diagnosis === 'Hypertension' ? 'high-risk' : 'low-risk'}`} style={{ padding: '0.4rem 0.85rem' }}>
                    {predictionResult.diagnosis}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Button Bar */}
            <div style={{ display: 'flex', justifyContent: 'center', borderTop: '1px solid var(--card-border)', paddingTop: '2rem' }}>
              <button className="btn-primary" onClick={() => {
                setFormData(DEFAULT_FORM_DATA);
                setErrors({});
                setCurrentStep(0);
                setScreen('wizard');
              }}>
                <RefreshCw size={16} /> Run New Assessment
              </button>
            </div>
          </div>
        )}

      </main>

      <footer style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
        <p>© 2026 CardioTree AI.</p>
      </footer>
    </div>
  );
}
