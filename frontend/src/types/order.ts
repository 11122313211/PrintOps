export type StageId = "collect" | "clarify" | "recommend" | "preflight" | "quote" | "confirm" | "export";
export type ViewName = "intake" | "compare" | "review";
export type ThemeMode = "paper" | "dark" | "high-contrast";

export interface DimensionsMap {
  finishedSize?: string;
  expandedSize?: string;
  dieCutSize?: string;
  packageSize?: string;
  packageInnerSize?: string;
  packageOuterSize?: string;
  [key: string]: string | undefined;
}

export interface ProductSpecs {
  [key: string]: string | number | boolean | null | undefined;
}

export interface UploadedFileMeta {
  fileName?: string;
  sizeBytes?: number;
  pageCount?: number | null;
  checkedAt?: string;
  status?: string;
  itemId?: string | null;
  [key: string]: unknown;
}

export interface OrderItem {
  itemId: string;
  itemIndex?: number;
  productType?: string;
  purpose?: string;
  quantity?: string;
  quantityValue?: number | null;
  quantityUnit?: string;
  size?: string;
  dimensions?: DimensionsMap;
  pages?: string | number;
  orientation?: string;
  paper?: string;
  printing?: string;
  finishing?: string;
  binding?: string;
  deadline?: string;
  budget?: string;
  productSpecs?: ProductSpecs;
  selectedOption?: string | null;
  uploadedFile?: UploadedFileMeta | null;
  [key: string]: unknown;
}

export interface OrderData {
  productType?: string;
  purpose?: string;
  quantity?: string;
  quantityValue?: number | null;
  quantityUnit?: string;
  size?: string;
  dimensions?: DimensionsMap;
  pages?: string | number;
  orientation?: string;
  paper?: string;
  printing?: string;
  finishing?: string;
  binding?: string;
  deadline?: string;
  budget?: string;
  platform?: string;
  productSpecs?: ProductSpecs;
  items?: OrderItem[];
  orderGenerated?: boolean;
  selectedOption?: string | null;
  [key: string]: unknown;
}

export interface FieldEvidence {
  quote?: string;
  source?: string;
  [key: string]: unknown;
}

export interface FieldMetaEntry {
  source?: string;
  confidence?: number;
  status?: string;
  evidence?: FieldEvidence;
  candidateValue?: unknown;
  [key: string]: unknown;
}

export interface ReviewField {
  fieldId: string;
  fieldPath: string;
  key: string;
  label: string;
  itemId?: string | null;
  itemIndex?: number | null;
  value?: unknown;
  candidateValue?: unknown;
  required?: boolean;
  status: string;
  provenance?: FieldMetaEntry | null;
}

export interface ReviewIssue {
  id?: string;
  kind?: string;
  field?: string;
  fieldId?: string;
  fieldPath?: string;
  label?: string;
  itemId?: string | null;
  itemIndex?: number | null;
  blocking?: boolean;
  section?: "now" | "handoff" | string;
  message: string;
  action?: string;
}

export interface ReviewSummary {
  fields?: ReviewField[];
  issues?: ReviewIssue[];
  blockingCount?: number;
  canGenerate?: boolean;
}

export interface ProductProfileParameter {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  hint?: string;
}

export interface ProductProfile {
  name?: string;
  summary?: string;
  readiness?: number;
  parameters?: ProductProfileParameter[];
  [key: string]: unknown;
}

export interface ProcessOptionEstimateLineItem {
  name: string;
  amount: number | string;
  basis?: string;
}

export interface ProcessOptionEstimate {
  status?: string;
  min?: number;
  max?: number;
  low?: number;
  high?: number;
  currency?: string;
  label?: string;
  summary?: string;
  unitPriceMin?: number;
  unitPriceMax?: number;
  disclaimer?: string;
  includes?: string[];
  excludes?: string[];
  missing?: string[];
  coverage?: { unknownProcesses?: string[] };
  lineItems?: ProcessOptionEstimateLineItem[];
  basis?: {
    sourceDescription?: string;
    version?: string;
    region?: string;
    effectiveFrom?: string;
    expiresAt?: string;
    confidence?: string;
  };
  [key: string]: unknown;
}

export interface ProcessOption {
  id: string;
  title: string;
  subtitle?: string;
  summary?: string;
  badge?: string;
  recommended?: boolean;
  printMode?: string;
  composition?: string;
  paper?: string;
  printing?: string;
  finishing?: string;
  binding?: string;
  leadTime?: string;
  costLevel?: string;
  scenario?: string;
  risks?: string[];
  estimate?: ProcessOptionEstimate;
  priceRange?: string;
  [key: string]: unknown;
}

export interface RunTraceEvent {
  step: string;
  status?: string;
  tool?: string;
  detail?: string;
  at?: string;
  durationMs?: number;
  latencyMs?: number;
  protocol?: string;
  totalTokens?: number;
  requestBytes?: number;
  truncated?: boolean;
  [key: string]: unknown;
}

export interface DecisionMeta {
  reason?: string;
  confidence?: string | number;
  humanConfirmationRequired?: boolean;
  nextStep?: string;
  [key: string]: unknown;
}

export interface ConfirmationState {
  status: string;
  confirmedAt?: string | null;
  confirmedRevision?: number | null;
  scope?: string;
}

export interface QuoteRequestItem {
  requestId: string;
  status: string;
  message?: string;
  platform?: string;
  itemId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface PreflightCheck {
  id?: string;
  label: string;
  status: string;
  detail: string;
}

export interface PreflightResult {
  ok?: boolean;
  status?: string;
  fileName?: string;
  message?: string;
  pageCount?: number | null;
  observedSizeMm?: [number, number] | number[] | null;
  measuredBleedMm?: number | null;
  expectedPagesMatch?: boolean | null;
  checks?: PreflightCheck[];
  warnings?: string[];
  stale?: boolean;
  scope?: string;
  limitations?: string;
  [key: string]: unknown;
}

export interface ValidationItemEntry {
  itemId?: string;
  itemIndex?: number;
  productType?: string;
  missingFields?: string[];
  productMissing?: string[];
  readiness?: number;
  risks?: Array<string | { message?: string; level?: string; severity?: string }>;
  [key: string]: unknown;
}

export interface ValidationSummary {
  valid?: boolean;
  readiness?: number;
  missingFields?: string[];
  risks?: Array<string | { message?: string; level?: string; severity?: string; code?: string }>;
  suggestions?: string[];
  multiProduct?: boolean;
  itemValidations?: ValidationItemEntry[];
  [key: string]: unknown;
}

export interface HandoffFieldEntry {
  key: string;
  fieldId: string;
  label: string;
  value?: unknown;
  status: string;
  aliases?: unknown;
  semanticConflict?: unknown;
}

export interface HandoffItemEntry {
  itemId: string;
  itemIndex?: number | null;
  title: string;
  fields?: HandoffFieldEntry[];
  selectedOption?: string | null;
  selectedOptionDetails?: {
    id?: string;
    title?: string;
    printMode?: string;
    composition?: string;
  } | null;
  file?: {
    fileName?: string;
    itemId?: string;
    checkedAt?: string;
    version?: string;
    scope?: string;
    limitations?: string;
    status?: string;
    inspectionLevel?: string;
    checks?: PreflightCheck[];
    warnings?: string[];
  };
}

export interface HandoffDocument {
  schemaVersion?: string;
  documentType?: string;
  orderId: string;
  revision: number;
  status: string;
  exportable: boolean;
  unitSystem?: string;
  generatedAt?: string;
  confirmedAt?: string | null;
  confirmedRevision?: number | null;
  confirmation?: ConfirmationState;
  sent?: boolean;
  items?: HandoffItemEntry[];
  issues?: ReviewIssue[];
  notes?: string[];
  markdown?: string;
  text?: string;
  [key: string]: unknown;
}

export interface QuickReplyItem {
  label: string;
  text?: string;
  data?: Record<string, unknown>;
}

export interface AvailableTool {
  name: string;
  description?: string;
  [key: string]: unknown;
}

export interface LlmSettingsState {
  enabled: boolean;
  url: string;
  model: string;
  keyConfigured: boolean;
  keyStorageWarning?: string;
  lastError?: string | null;
  lastProtocol?: string | null;
  capabilities?: {
    agent?: string;
    json?: string;
    native?: string;
    chat?: string;
    chosenProtocol?: string;
    detail?: string;
  };
  [key: string]: unknown;
}

export interface OrderSnapshot {
  sessionId?: string;
  revision?: number;
  status?: string | null;
  orderStatus?: string | null;
  stage?: string;
  workflowStage?: string;
  workflowLabel?: string;
  nextAction?: string;
  order: OrderData;
  missingFields?: string[];
  quickReplies?: QuickReplyItem[];
  options?: ProcessOption[];
  selectedOption?: string | null;
  activeItemSelectedOption?: string | null;
  activeItemIndex?: number | null;
  activeItemId?: string | null;
  orderGenerated?: boolean;
  handoff?: unknown;
  handoffDocument?: HandoffDocument | null;
  confirmation?: ConfirmationState;
  quoteRequest?: QuoteRequestItem | null;
  quoteRequests?: QuoteRequestItem[];
  activeQuoteRequestId?: string | null;
  toolTrace?: string[];
  runId?: string;
  runTrace?: RunTraceEvent[];
  availableTools?: AvailableTool[];
  productProfile?: ProductProfile | null;
  fieldMeta?: Record<string, FieldMetaEntry>;
  conflicts?: unknown[];
  decision?: DecisionMeta | null;
  review?: ReviewSummary | null;
  validation?: ValidationSummary | null;
  uploadedFile?: UploadedFileMeta | null;
  preflightResults?: PreflightResult | Record<string, PreflightResult> | null;
  messages?: Array<string | { role?: string; text?: string }>;
  history?: Array<{ role?: string; text?: string }>;
  toolResult?: Record<string, unknown> | null;
  llm?: LlmSettingsState;
  readiness?: number;
  progress?: number;
  canonicalOrder?: Record<string, unknown>;
  needsReconciliation?: boolean;
  [key: string]: unknown;
}

export interface ProviderInfo {
  id: string;
  name: string;
  connectionStatus?: string;
  mode?: string;
  verified?: boolean;
  networkEnabled?: boolean;
  supplierProfile?: {
    categories?: string[];
    maxSize?: string;
    leadTime?: string;
  };
}

export interface ProductCatalogCategory {
  name: string;
  items?: Array<string | { name?: string; label?: string; prompt?: string }>;
  products?: Array<string | { name?: string; label?: string; prompt?: string }>;
  [key: string]: unknown;
}

export interface OrderHistorySummary {
  id: string;
  orderId: string;
  status: string;
  updatedAt: string | number;
  revision?: number;
  order: OrderData;
}

export interface SpecPreset {
  id: string;
  fields: {
    paper: string;
    printing: string;
    finishing: string;
    binding: string;
  };
  createdAt: number;
}
