export type ColumnDataType = 'text' | 'number' | 'date' | 'currency' | 'empty';

export interface ColumnProfile {
  name: string;
  inferredType: ColumnDataType;
  nonNullCount: number;
  nullCount: number;
  sampleValues: string[];
}

export interface RawDataset {
  fileName: string;
  fileSize: number;
  sheetName?: string;
  headers: string[];
  rows: Record<string, unknown>[];
  columns: ColumnProfile[];
  rawRowCount: number;
}

export interface ProductColumnMapping {
  productId: string;
  productName: string;
  category: string;
  unitPrice: string;
  costPrice: string;
  currentStock: string;
  leadTimeDays: string;
  minStock: string;
}

export interface SalesColumnMapping {
  saleId: string;
  orderDate: string;
  productId: string;
  quantity: string;
  unitPrice: string;
  totalRevenue: string;
  channel: string;
}

export interface ProductRecord {
  productId: string;
  productName: string;
  category: string | null;
  unitPrice: number | null;
  costPrice: number | null;
  currentStock: number | null;
  leadTimeDays: number | null;
  minStock: number | null;
}

export interface JoinedSaleRecord {
  rowIndex: number;
  saleId: string | null;
  orderDate: Date;
  dateISO: string;
  yearMonth: string; // YYYY-MM
  monthIndex: number; // 0-11
  dayOfWeek: number; // 0 (Dom) - 6 (Sab)
  productId: string;
  productName: string;
  category: string | null;
  quantity: number;
  unitPrice: number | null;
  totalRevenue: number | null;
  revenueEstimatedFromCatalog: boolean;
  channel: string | null;
  matchedInCatalog: boolean;
}

export interface DataQualityReport {
  productsRawCount: number;
  productsValidCount: number;
  productsDuplicatesRemoved: number;
  productsMissingValuesCount: number;
  salesRawCount: number;
  salesValidCount: number;
  salesDuplicatesRemoved: number;
  salesInvalidDateCount: number;
  salesInvalidQtyCount: number;
  salesMissingProductIdCount: number;
  orphanSalesCount: number; // sales with productId not found in Cadastro Produtos
  orphanProductIds: string[];
  catalogProductsWithoutSalesCount: number;
  revenueAvailable: boolean;
  revenueEstimatedCount: number;
  hasCategory: boolean;
  hasSaleId: boolean;
  hasCurrentStock: boolean;
  hasLeadTime: boolean;
  hasCostPrice: boolean;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  warnings: string[];
}

export interface DashboardFilters {
  startMonth: string; // 'ALL' or 'YYYY-MM'
  endMonth: string; // 'ALL' or 'YYYY-MM'
  category: string; // 'ALL' or category name
  productId: string; // 'ALL' or productId
}

export interface ProductAnalytics {
  productId: string;
  productName: string;
  category: string;
  unitPrice: number | null;
  costPrice: number | null;
  currentStock: number | null;
  leadTimeDays: number | null;
  totalQuantity: number;
  totalRevenue: number | null;
  orderCount: number;
  activeMonths: number;
  monthlySeries: { yearMonth: string; quantity: number; revenue: number | null }[];
  monthlyAvgQuantity: number;
  monthlyAvgRevenue: number | null;
  stdDevMonthlyQty: number;
  growthRatePct: number | null; // H2 vs H1 or second half vs first half
  trendDirection: 'crescente' | 'estavel' | 'queda' | 'insuficiente';
  revenueSharePct: number;
  cumulativeSharePct: number;
  abcClass: 'A' | 'B' | 'C';
}

export interface MonthlyAggregate {
  yearMonth: string;
  label: string;
  quantity: number;
  revenue: number | null;
  ordersCount: number;
  activeProductsCount: number;
  momQtyGrowthPct: number | null;
  momRevGrowthPct: number | null;
}

export interface WeekdayAggregate {
  dayIndex: number;
  dayName: string;
  shortName: string;
  quantity: number;
  revenue: number | null;
  ordersCount: number;
  sharePct: number;
}

export interface CategoryAggregate {
  category: string;
  quantity: number;
  revenue: number | null;
  productsCount: number;
  sharePct: number;
}

export interface DashboardKPIs {
  totalRevenue: number | null;
  totalUnitsSold: number;
  distinctProductsSold: number;
  catalogTotalProducts: number;
  averageTicket: number | null;
  averageTicketBasis: 'order_id' | 'transaction_row' | 'unavailable';
  bestSellingProduct: { productId: string; productName: string; quantity: number; revenue: number | null } | null;
  worstSellingProduct: { productId: string; productName: string; quantity: number; revenue: number | null } | null;
  salesGrowthPct: number | null; // Comparing H2 vs H1 or last month vs first month
  salesGrowthLabel: string;
  monthlyAverageUnits: number;
  monthlyAverageRevenue: number | null;
  peakMonth: MonthlyAggregate | null;
  troughMonth: MonthlyAggregate | null;
  peakWeekday: WeekdayAggregate | null;
  troughWeekday: WeekdayAggregate | null;
}

export type ForecastMethodId = 'linear_trend' | 'holt_damped' | 'moving_average' | 'ensemble';

export interface ModelEvaluationMetrics {
  method: ForecastMethodId;
  label: string;
  description: string;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  backtestPoints: number;
}

export interface ForecastPoint {
  yearMonth: string;
  label: string;
  actualQty: number | null;
  actualRevenue: number | null;
  movingAverageQty: number | null;
  linearTrendQty: number | null;
  holtQty: number | null;
  ensembleQty: number | null;
  forecastLowerQty: number | null;
  forecastUpperQty: number | null;
  predictedRevenue: number | null;
  isForecast: boolean;
}

export interface ProductForecast {
  productId: string;
  productName: string;
  category: string;
  sufficientHistory: boolean;
  activeMonths: number;
  historicalAvgMonthlyQty: number;
  trendSlopePerMonth: number;
  mae: number | null;
  rmse: number | null;
  next3Months: { yearMonth: string; label: string; predictedQty: number; lowerQty: number; upperQty: number }[];
  totalNext3MonthsQty: number;
  changeVsRecentAvgPct: number | null;
  note: string;
}

export interface DemandForecastSummary {
  horizonMonths: number;
  sufficientAggregateHistory: boolean;
  recommendedMethod: ForecastMethodId;
  modelMetrics: ModelEvaluationMetrics[];
  timeline: ForecastPoint[];
  totalPredicted3MUnits: number;
  totalPredicted3MRevenue: number | null;
  avgMonthlyPredictedUnits: number;
  expectedChangeVsLast3MAvgPct: number | null;
  productForecasts: ProductForecast[];
  methodologicalNotes: string[];
  limitations: string[];
}

export type StockStatus = 'ruptura_risco' | 'baixo_giro' | 'excesso_risco' | 'adequado' | 'dados_insuficientes';

export interface StockOptimizationItem {
  productId: string;
  productName: string;
  category: string;
  abcClass: 'A' | 'B' | 'C';
  abcSharePct: number;
  avgMonthlyDemand: number;
  recent3MMonthlyDemand: number;
  predictedNext3MTotal: number;
  predictedMonthlyDemand: number;
  currentStock: number | null;
  leadTimeDays: number | null;
  daysOfCoverage: number | null;
  safetyStock: number | null;
  reorderPoint: number | null;
  suggestedReplenishmentQty: number;
  replenishmentNote: string;
  status: StockStatus;
  statusLabel: string;
  missingOperationalFields: string[];
}

export type AlertType =
  | 'demanda_crescente'
  | 'risco_ruptura'
  | 'baixo_giro'
  | 'queda_vendas'
  | 'necessidade_reposicao';

export interface SmartAlert {
  id: string;
  type: AlertType;
  typeLabel: string;
  severity: 'alta' | 'media' | 'informativa';
  productId: string;
  productName: string;
  category: string;
  metricSummary: string;
  description: string;
  recommendation: string;
}

export interface ExecutiveReportData {
  generatedAt: string;
  dataSourceLabel: string;
  periodLabel: string;
  salesDiagnosis: string[];
  topAndBottomPerformance: string[];
  keyTrends: string[];
  forecastSummary: string[];
  inventoryIssues: string[];
  strategicRecommendations: string[];
  dataLimitationsAndImprovements: string[];
}
