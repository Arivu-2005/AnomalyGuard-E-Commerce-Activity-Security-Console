import {
  ANOMALY_TYPE_LABELS,
  AlertItem,
  AnomalyType,
  FEATURE_KEYS,
  FeatureKey,
  FeatureVector,
  RawSessionInput,
  SessionRecord,
} from '../types';

/**
 * Deterministic PRNG (Mulberry32) so synthetic datasets are repeatable per seed.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(randRange(rng, min, max + 1));
}

function randNormal(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

const ANOMALY_TYPES: Exclude<AnomalyType, 'normal'>[] = [
  'account_takeover',
  'card_testing',
  'bot_fake_account',
  'payment_fraud',
  'promo_abuse',
];

/**
 * Generates a realistic synthetic dataset of e-commerce user sessions (default 5,000 rows, ~4% anomalies).
 */
export function generateSyntheticDataset(
  totalRows = 5000,
  anomalyRatio = 0.04,
  seed = 20261209
): RawSessionInput[] {
  const rng = createSeededRng(seed);
  const numAnomalies = Math.round(totalRows * anomalyRatio);
  const numUsers = 850;
  const nowMs = Date.now();
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

  // Assign anomaly indices deterministically across the dataset
  const isAnomalySlot = new Uint8Array(totalRows);
  let placed = 0;
  while (placed < numAnomalies) {
    const idx = Math.floor(rng() * totalRows);
    if (isAnomalySlot[idx] === 0) {
      isAnomalySlot[idx] = 1;
      placed++;
    }
  }

  const rows: RawSessionInput[] = new Array(totalRows);

  for (let i = 0; i < totalRows; i++) {
    const dayOffsetMs = Math.floor(rng() * fourteenDaysMs);
    const tsDate = new Date(nowMs - dayOffsetMs);
    const userNum = 1001 + Math.floor(rng() * numUsers);
    const user_id = `USR-${userNum}`;

    if (isAnomalySlot[i] === 0) {
      // Realistic normal e-commerce session (with ~2.5% legitimate travelers / high-value shoppers)
      const isLegitOutlier = rng() < 0.025;
      const loginHour = isLegitOutlier
        ? randInt(rng, 0, 23)
        : Math.min(23, Math.max(0, Math.round(randNormal(rng, 15, 4))));
      tsDate.setHours(loginHour, randInt(rng, 0, 59), randInt(rng, 0, 59), 0);

      rows[i] = {
        id: `SES-${String(i + 1).padStart(5, '0')}`,
        user_id,
        timestamp: tsDate.toISOString(),
        label: 0,
        anomaly_type: 'normal',
        features: {
          login_hour: loginHour,
          failed_login_attempts: isLegitOutlier ? randInt(rng, 1, 3) : (rng() < 0.92 ? 0 : randInt(rng, 1, 2)),
          ip_changes_24h: isLegitOutlier ? randInt(rng, 1, 3) : (rng() < 0.85 ? 0 : 1),
          new_device: isLegitOutlier ? (rng() < 0.65 ? 1 : 0) : (rng() < 0.12 ? 1 : 0),
          geo_distance_km: isLegitOutlier
            ? Number(randRange(rng, 180, 1400).toFixed(1))
            : Number(Math.max(0, randNormal(rng, 18, 16)).toFixed(1)),
          orders_24h: isLegitOutlier ? randInt(rng, 1, 4) : (rng() < 0.55 ? 0 : randInt(rng, 1, 2)),
          avg_order_value: isLegitOutlier
            ? Number(randRange(rng, 220, 950).toFixed(2))
            : Number(Math.max(12, randNormal(rng, 82, 38)).toFixed(2)),
          cart_to_purchase_secs: isLegitOutlier
            ? randInt(rng, 35, 160)
            : Math.round(Math.max(45, randNormal(rng, 280, 115))),
          payment_failures: isLegitOutlier ? randInt(rng, 0, 2) : (rng() < 0.95 ? 0 : 1),
          account_age_days: randInt(rng, 30, 1400),
          session_duration_min: Number(Math.max(2.0, randNormal(rng, 14, 6)).toFixed(1)),
          pages_per_min: Number(Math.max(0.8, randNormal(rng, 2.7, 1.0)).toFixed(1)),
          is_vpn: isLegitOutlier ? (rng() < 0.55 ? 1 : 0) : (rng() < 0.05 ? 1 : 0),
          shipping_billing_mismatch: isLegitOutlier ? (rng() < 0.3 ? 1 : 0) : (rng() < 0.04 ? 1 : 0),
        },
      };
    } else {
      const aType = ANOMALY_TYPES[i % ANOMALY_TYPES.length];
      let features: FeatureVector;
      let loginHour = randInt(rng, 0, 23);

      switch (aType) {
        case 'account_takeover':
          loginHour = randInt(rng, 0, 4);
          features = {
            login_hour: loginHour,
            failed_login_attempts: randInt(rng, 4, 12),
            ip_changes_24h: randInt(rng, 4, 11),
            new_device: 1,
            geo_distance_km: Number(randRange(rng, 900, 6800).toFixed(1)),
            orders_24h: randInt(rng, 1, 4),
            avg_order_value: Number(randRange(rng, 180, 750).toFixed(2)),
            cart_to_purchase_secs: randInt(rng, 25, 95),
            payment_failures: randInt(rng, 1, 4),
            account_age_days: randInt(rng, 180, 1200),
            session_duration_min: Number(randRange(rng, 3.0, 9.5).toFixed(1)),
            pages_per_min: Number(randRange(rng, 4.5, 11.0).toFixed(1)),
            is_vpn: 1,
            shipping_billing_mismatch: rng() < 0.7 ? 1 : 0,
          };
          break;

        case 'card_testing':
          loginHour = randInt(rng, 0, 23);
          features = {
            login_hour: loginHour,
            failed_login_attempts: randInt(rng, 0, 2),
            ip_changes_24h: randInt(rng, 2, 6),
            new_device: rng() < 0.75 ? 1 : 0,
            geo_distance_km: Number(randRange(rng, 40, 1200).toFixed(1)),
            orders_24h: randInt(rng, 8, 24),
            avg_order_value: Number(randRange(rng, 1.5, 9.5).toFixed(2)),
            cart_to_purchase_secs: randInt(rng, 3, 16),
            payment_failures: randInt(rng, 5, 18),
            account_age_days: randInt(rng, 1, 120),
            session_duration_min: Number(randRange(rng, 2.0, 8.0).toFixed(1)),
            pages_per_min: Number(randRange(rng, 6.0, 15.0).toFixed(1)),
            is_vpn: rng() < 0.65 ? 1 : 0,
            shipping_billing_mismatch: rng() < 0.5 ? 1 : 0,
          };
          break;

        case 'bot_fake_account':
          loginHour = randInt(rng, 0, 23);
          features = {
            login_hour: loginHour,
            failed_login_attempts: randInt(rng, 0, 3),
            ip_changes_24h: randInt(rng, 2, 8),
            new_device: 1,
            geo_distance_km: Number(randRange(rng, 120, 3200).toFixed(1)),
            orders_24h: randInt(rng, 0, 3),
            avg_order_value: Number(randRange(rng, 15, 120).toFixed(2)),
            cart_to_purchase_secs: randInt(rng, 2, 12),
            payment_failures: randInt(rng, 0, 2),
            account_age_days: randInt(rng, 0, 3),
            session_duration_min: Number(randRange(rng, 0.3, 1.8).toFixed(1)),
            pages_per_min: Number(randRange(rng, 24.0, 58.0).toFixed(1)),
            is_vpn: rng() < 0.8 ? 1 : 0,
            shipping_billing_mismatch: 0,
          };
          break;

        case 'payment_fraud':
          loginHour = randInt(rng, 0, 6);
          features = {
            login_hour: loginHour,
            failed_login_attempts: randInt(rng, 1, 5),
            ip_changes_24h: randInt(rng, 1, 5),
            new_device: 1,
            geo_distance_km: Number(randRange(rng, 400, 4200).toFixed(1)),
            orders_24h: randInt(rng, 2, 6),
            avg_order_value: Number(randRange(rng, 1100, 4200).toFixed(2)),
            cart_to_purchase_secs: randInt(rng, 15, 70),
            payment_failures: randInt(rng, 2, 7),
            account_age_days: randInt(rng, 5, 240),
            session_duration_min: Number(randRange(rng, 3.0, 12.0).toFixed(1)),
            pages_per_min: Number(randRange(rng, 3.0, 9.0).toFixed(1)),
            is_vpn: rng() < 0.6 ? 1 : 0,
            shipping_billing_mismatch: 1,
          };
          break;

        case 'promo_abuse':
        default:
          loginHour = randInt(rng, 8, 23);
          features = {
            login_hour: loginHour,
            failed_login_attempts: 0,
            ip_changes_24h: randInt(rng, 2, 6),
            new_device: 1,
            geo_distance_km: Number(randRange(rng, 15, 500).toFixed(1)),
            orders_24h: randInt(rng, 6, 15),
            avg_order_value: Number(randRange(rng, 12, 36).toFixed(2)),
            cart_to_purchase_secs: randInt(rng, 12, 55),
            payment_failures: randInt(rng, 0, 2),
            account_age_days: randInt(rng, 0, 2),
            session_duration_min: Number(randRange(rng, 4.0, 15.0).toFixed(1)),
            pages_per_min: Number(randRange(rng, 5.0, 14.0).toFixed(1)),
            is_vpn: rng() < 0.7 ? 1 : 0,
            shipping_billing_mismatch: 1,
          };
          break;
      }

      tsDate.setHours(loginHour, randInt(rng, 0, 59), randInt(rng, 0, 59), 0);
      rows[i] = {
        id: `SES-${String(i + 1).padStart(5, '0')}`,
        user_id,
        timestamp: tsDate.toISOString(),
        label: 1,
        anomaly_type: aType,
        features,
      };
    }
  }

  // Sort most recent sessions first so dashboard & tables are immediately intuitive
  rows.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  return rows;
}

/**
 * Infers the closest anomaly category when scoring an unlabeled live or uploaded session.
 */
export function inferAnomalyType(f: FeatureVector, isAnomaly: boolean): AnomalyType {
  if (!isAnomaly) return 'normal';
  if (f.pages_per_min >= 18 && f.session_duration_min <= 3) return 'bot_fake_account';
  if (f.payment_failures >= 4 && f.avg_order_value <= 25 && f.orders_24h >= 5) return 'card_testing';
  if (f.failed_login_attempts >= 3 || (f.ip_changes_24h >= 4 && f.geo_distance_km >= 500)) {
    return 'account_takeover';
  }
  if (f.avg_order_value >= 750 && (f.shipping_billing_mismatch === 1 || f.new_device === 1)) {
    return 'payment_fraud';
  }
  if (f.account_age_days <= 5 && f.orders_24h >= 4) return 'promo_abuse';
  if (f.shipping_billing_mismatch === 1 && f.avg_order_value >= 400) return 'payment_fraud';
  return 'account_takeover';
}

/**
 * Produces human-readable reasons explaining why a session is risky or normal.
 */
export function explainSessionReasons(f: FeatureVector, isAnomaly: boolean): string[] {
  const reasons: string[] = [];

  if (f.failed_login_attempts >= 3) {
    reasons.push(`Many failed logins (${f.failed_login_attempts} attempts)`);
  }
  if (f.geo_distance_km >= 300) {
    reasons.push(`Unusual login location (${Math.round(f.geo_distance_km).toLocaleString()} km away)`);
  }
  if (f.ip_changes_24h >= 3) {
    reasons.push(`Frequent IP changes (${f.ip_changes_24h} in 24h)`);
  }
  if (f.orders_24h >= 5) {
    reasons.push(`Abnormal order frequency (${f.orders_24h} orders in 24h)`);
  }
  if (f.pages_per_min >= 12) {
    reasons.push(`Bot-like browsing speed (${f.pages_per_min.toFixed(1)} pages/min)`);
  }
  if (f.shipping_billing_mismatch === 1 && f.new_device === 1) {
    reasons.push('Address mismatch on new device');
  } else if (f.shipping_billing_mismatch === 1) {
    reasons.push('Shipping and billing address mismatch');
  } else if (f.new_device === 1 && f.geo_distance_km >= 100) {
    reasons.push('Unrecognized device from distant region');
  }
  if (f.payment_failures >= 3) {
    reasons.push(`Repeated payment failures (${f.payment_failures} declined)`);
  }
  if (f.cart_to_purchase_secs <= 20 && f.orders_24h >= 1) {
    reasons.push(`Automated checkout speed (${Math.round(f.cart_to_purchase_secs)}s cart-to-purchase)`);
  }
  if (f.avg_order_value >= 800) {
    reasons.push(`Unusually high average order value ($${Math.round(f.avg_order_value).toLocaleString()})`);
  }
  if (f.is_vpn === 1) {
    reasons.push('VPN or proxy exit node detected');
  }
  if (f.account_age_days <= 3 && (f.orders_24h >= 3 || f.pages_per_min >= 10)) {
    reasons.push(`Brand-new account (${f.account_age_days} days old) with elevated activity`);
  }
  if (f.login_hour >= 0 && f.login_hour <= 4 && f.geo_distance_km >= 150) {
    reasons.push(`Late-night login activity (${String(f.login_hour).padStart(2, '0')}:00)`);
  }

  if (reasons.length === 0) {
    if (isAnomaly) {
      reasons.push('Combined multi-feature deviation isolated in shallow tree depth');
    } else {
      reasons.push('All session behavioral and transaction metrics fall within normal baseline');
    }
  }

  return reasons;
}

/**
 * Triggers a browser CSV download without any external network calls.
 */
function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Downloads the current session dataset as a CSV file.
 */
export function exportDatasetToCSV(records: SessionRecord[]): void {
  const headers = ['user_id', 'timestamp', ...FEATURE_KEYS, 'label', 'anomaly_type'];
  const lines = [headers.join(',')];

  for (const r of records) {
    const row = [
      escapeCsvCell(r.user_id),
      escapeCsvCell(r.timestamp),
      ...FEATURE_KEYS.map((k) => r[k]),
      r.label,
      escapeCsvCell(r.anomaly_type),
    ];
    lines.push(row.join(','));
  }

  triggerCsvDownload('anomalyguard_sessions.csv', lines.join('\n'));
}

/**
 * Downloads the alerts table as a CSV file.
 */
export function exportAlertsToCSV(alerts: AlertItem[]): void {
  const headers = [
    'alert_id',
    'user_id',
    'timestamp',
    'anomaly_type',
    'risk_score',
    'risk_level',
    'status',
    'reasons',
  ];
  const lines = [headers.join(',')];

  for (const a of alerts) {
    lines.push(
      [
        escapeCsvCell(a.id),
        escapeCsvCell(a.user_id),
        escapeCsvCell(a.timestamp),
        escapeCsvCell(ANOMALY_TYPE_LABELS[a.anomaly_type]),
        a.riskScore,
        a.riskLevel,
        a.status,
        escapeCsvCell(a.reasons.join('; ')),
      ].join(',')
    );
  }

  triggerCsvDownload('anomalyguard_alerts_report.csv', lines.join('\n'));
}

/**
 * Parses a single CSV line respecting quoted fields and escaped quotes.
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface CsvParseResult {
  ok: true;
  rows: RawSessionInput[];
}

export interface CsvParseError {
  ok: false;
  error: string;
  missingColumns: string[];
}

const VALID_ANOMALY_TYPES = new Set<string>([
  'normal',
  'account_takeover',
  'card_testing',
  'bot_fake_account',
  'payment_fraud',
  'promo_abuse',
]);

/**
 * Parses an uploaded CSV string in-browser and validates all 14 required feature columns.
 */
export function parseUploadedCSV(csvText: string): CsvParseResult | CsvParseError {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {
      ok: false,
      error: 'The uploaded CSV file is empty.',
      missingColumns: [...FEATURE_KEYS],
    };
  }

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      ok: false,
      error: 'CSV must contain a header row and at least one data row.',
      missingColumns: [],
    };
  }

  const rawHeaders = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const headerIndex = new Map<string, number>();
  rawHeaders.forEach((h, idx) => {
    if (h) headerIndex.set(h, idx);
  });

  const missingColumns = FEATURE_KEYS.filter((col) => !headerIndex.has(col));
  if (missingColumns.length > 0) {
    return {
      ok: false,
      error: `Missing required feature column(s): ${missingColumns.join(', ')}`,
      missingColumns,
    };
  }

  const userIdx = headerIndex.get('user_id');
  const tsIdx = headerIndex.get('timestamp');
  const labelIdx = headerIndex.get('label');
  const typeIdx = headerIndex.get('anomaly_type');

  const rows: RawSessionInput[] = [];
  const now = Date.now();

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    if (cells.length === 1 && cells[0] === '') continue;

    const features: Partial<Record<FeatureKey, number | null>> = {};
    for (const key of FEATURE_KEYS) {
      const colIdx = headerIndex.get(key)!;
      const cellVal = cells[colIdx] ?? '';
      if (cellVal === '' || cellVal.toLowerCase() === 'null' || cellVal.toLowerCase() === 'nan') {
        features[key] = null;
      } else {
        const parsed = Number(cellVal);
        features[key] = Number.isFinite(parsed) ? parsed : null;
      }
    }

    const user_id =
      userIdx !== undefined && cells[userIdx] ? cells[userIdx] : `CSV-USR-${1000 + i}`;
    const rawTs = tsIdx !== undefined ? cells[tsIdx] : '';
    const parsedTs = rawTs && !Number.isNaN(Date.parse(rawTs))
      ? new Date(rawTs).toISOString()
      : new Date(now - i * 60000).toISOString();

    const rawLabel = labelIdx !== undefined ? Number(cells[labelIdx]) : 0;
    const label: 0 | 1 = rawLabel === 1 ? 1 : 0;

    const rawType = typeIdx !== undefined ? (cells[typeIdx] || '').toLowerCase() : '';
    const anomaly_type: AnomalyType = VALID_ANOMALY_TYPES.has(rawType)
      ? (rawType as AnomalyType)
      : label === 1
      ? 'account_takeover'
      : 'normal';

    rows.push({
      id: `CSV-${String(i).padStart(5, '0')}`,
      user_id,
      timestamp: parsedTs,
      label,
      anomaly_type,
      features,
    });
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error: 'No valid data rows were found in the uploaded CSV.',
      missingColumns: [],
    };
  }

  return { ok: true, rows };
}
