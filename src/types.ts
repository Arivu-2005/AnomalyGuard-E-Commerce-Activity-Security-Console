/**
 * Shared domain types and feature definitions for AnomalyGuard.
 */

export const FEATURE_KEYS = [
  'login_hour',
  'failed_login_attempts',
  'ip_changes_24h',
  'new_device',
  'geo_distance_km',
  'orders_24h',
  'avg_order_value',
  'cart_to_purchase_secs',
  'payment_failures',
  'account_age_days',
  'session_duration_min',
  'pages_per_min',
  'is_vpn',
  'shipping_billing_mismatch',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type AnomalyType =
  | 'normal'
  | 'account_takeover'
  | 'card_testing'
  | 'bot_fake_account'
  | 'payment_fraud'
  | 'promo_abuse';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type AlertStatus = 'New' | 'Reviewed' | 'Blocked' | 'Dismissed';

export type PageId =
  | 'dashboard'
  | 'training'
  | 'detection'
  | 'alerts'
  | 'users'
  | 'reports'
  | 'architecture';

export type FeatureVector = Record<FeatureKey, number>;

export interface SessionRecord extends FeatureVector {
  id: string;
  user_id: string;
  timestamp: string;
  /** Ground-truth label used strictly for evaluation metrics (0 = normal, 1 = anomaly) */
  label: 0 | 1;
  anomaly_type: AnomalyType;
}

export interface RawSessionInput {
  id?: string;
  user_id: string;
  timestamp: string;
  label: 0 | 1;
  anomaly_type: AnomalyType;
  features: Partial<Record<FeatureKey, number | null>>;
}

export interface AlertItem {
  id: string;
  sessionId: string;
  user_id: string;
  timestamp: string;
  anomaly_type: AnomalyType;
  rawScore: number;
  riskScore: number;
  riskLevel: RiskLevel;
  reasons: string[];
  status: AlertStatus;
}

export interface UserSummary {
  user_id: string;
  activityCount: number;
  anomalyCount: number;
  maxRiskScore: number;
  riskLevel: RiskLevel;
  primaryThreat: AnomalyType;
  lastActivity: string;
  isBlocked: boolean;
}

export interface ModelConfig {
  numTrees: number;
  sampleSize: number;
  contamination: number; // fraction e.g. 0.04 for 4%
}

export interface PreprocessingSummary {
  originalCount: number;
  duplicatesRemoved: number;
  missingValuesImputed: number;
  finalCount: number;
  medians: number[];
  means: number[];
  stds: number[];
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface RocPoint {
  fpr: number;
  tpr: number;
}

export interface ScoreBin {
  binLabel: string;
  midpoint: number;
  normalCount: number;
  anomalyCount: number;
}

export interface ModelMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  rocAuc: number;
  confusionMatrix: ConfusionMatrix;
  rocCurve: RocPoint[];
  scoreHistogram: ScoreBin[];
  threshold: number;
}

export interface FeatureMeta {
  key: FeatureKey;
  label: string;
  group: 'auth' | 'order' | 'behavior';
  isBinary?: boolean;
  min: number;
  max: number;
  step: number;
  unit?: string;
  defaultNormal: number;
  defaultAttacker: number;
  description: string;
}

export const FEATURE_META: FeatureMeta[] = [
  {
    key: 'login_hour',
    label: 'Login Hour (0–23)',
    group: 'auth',
    min: 0,
    max: 23,
    step: 1,
    unit: 'hr',
    defaultNormal: 14,
    defaultAttacker: 2,
    description: 'Hour of day in 24h format when the session began',
  },
  {
    key: 'failed_login_attempts',
    label: 'Failed Login Attempts',
    group: 'auth',
    min: 0,
    max: 50,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 7,
    description: 'Consecutive failed login tries prior to session start',
  },
  {
    key: 'ip_changes_24h',
    label: 'IP Changes (24h)',
    group: 'auth',
    min: 0,
    max: 50,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 6,
    description: 'Distinct IP addresses used by this account in 24 hours',
  },
  {
    key: 'new_device',
    label: 'New Device Flag',
    group: 'auth',
    isBinary: true,
    min: 0,
    max: 1,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 1,
    description: '1 if unrecognized device fingerprint, 0 otherwise',
  },
  {
    key: 'geo_distance_km',
    label: 'Geo Distance (km)',
    group: 'auth',
    min: 0,
    max: 20000,
    step: 10,
    unit: 'km',
    defaultNormal: 12,
    defaultAttacker: 3400,
    description: 'Distance from customer home/usual login location',
  },
  {
    key: 'is_vpn',
    label: 'VPN / Proxy Flag',
    group: 'auth',
    isBinary: true,
    min: 0,
    max: 1,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 1,
    description: '1 if session originates from known VPN or proxy node',
  },
  {
    key: 'orders_24h',
    label: 'Orders (24h)',
    group: 'order',
    min: 0,
    max: 100,
    step: 1,
    defaultNormal: 1,
    defaultAttacker: 5,
    description: 'Total checkout orders placed in the past 24 hours',
  },
  {
    key: 'avg_order_value',
    label: 'Avg Order Value ($)',
    group: 'order',
    min: 0,
    max: 25000,
    step: 1,
    unit: '$',
    defaultNormal: 78,
    defaultAttacker: 1450,
    description: 'Average monetary value per order in USD',
  },
  {
    key: 'cart_to_purchase_secs',
    label: 'Cart-to-Purchase (sec)',
    group: 'order',
    min: 1,
    max: 7200,
    step: 1,
    unit: 's',
    defaultNormal: 240,
    defaultAttacker: 14,
    description: 'Seconds elapsed between adding item and completing checkout',
  },
  {
    key: 'payment_failures',
    label: 'Payment Failures',
    group: 'order',
    min: 0,
    max: 50,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 4,
    description: 'Declined card or payment authorization attempts',
  },
  {
    key: 'shipping_billing_mismatch',
    label: 'Address Mismatch Flag',
    group: 'order',
    isBinary: true,
    min: 0,
    max: 1,
    step: 1,
    defaultNormal: 0,
    defaultAttacker: 1,
    description: '1 if shipping and billing addresses are in different regions',
  },
  {
    key: 'account_age_days',
    label: 'Account Age (days)',
    group: 'behavior',
    min: 0,
    max: 5000,
    step: 1,
    unit: 'd',
    defaultNormal: 420,
    defaultAttacker: 2,
    description: 'Number of days since the customer account was registered',
  },
  {
    key: 'session_duration_min',
    label: 'Session Duration (min)',
    group: 'behavior',
    min: 0.1,
    max: 300,
    step: 0.5,
    unit: 'm',
    defaultNormal: 14.5,
    defaultAttacker: 2.2,
    description: 'Total active duration of the browsing session in minutes',
  },
  {
    key: 'pages_per_min',
    label: 'Pages / Min',
    group: 'behavior',
    min: 0.1,
    max: 120,
    step: 0.5,
    unit: 'p/m',
    defaultNormal: 2.6,
    defaultAttacker: 18.5,
    description: 'Average page navigation velocity during the session',
  },
];

export const ANOMALY_TYPE_LABELS: Record<AnomalyType, string> = {
  normal: 'Normal',
  account_takeover: 'Account Takeover',
  card_testing: 'Card Testing',
  bot_fake_account: 'Bot / Fake Account',
  payment_fraud: 'Payment Fraud',
  promo_abuse: 'Promo Abuse',
};
