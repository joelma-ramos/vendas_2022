import type {
  CategoryAggregate,
  DashboardFilters,
  DashboardKPIs,
  DataQualityReport,
  DemandForecastSummary,
  ExecutiveReportData,
  ForecastMethodId,
  ForecastPoint,
  JoinedSaleRecord,
  ModelEvaluationMetrics,
  MonthlyAggregate,
  ProductAnalytics,
  ProductForecast,
  ProductRecord,
  SmartAlert,
  StockOptimizationItem,
  WeekdayAggregate,
} from '../types/bi';
import { formatBRL, formatNumber, formatPercent, formatYearMonthLabel, formatYearMonthLong } from './formatters';

const WEEKDAY_NAMES = [
  { dayIndex: 1, dayName: 'Segunda-feira', shortName: 'Seg' },
  { dayIndex: 2, dayName: 'Terça-feira', shortName: 'Ter' },
  { dayIndex: 3, dayName: 'Quarta-feira', shortName: 'Qua' },
  { dayIndex: 4, dayName: 'Quinta-feira', shortName: 'Qui' },
  { dayIndex: 5, dayName: 'Sexta-feira', shortName: 'Sex' },
  { dayIndex: 6, dayName: 'Sábado', shortName: 'Sáb' },
  { dayIndex: 0, dayName: 'Domingo', shortName: 'Dom' },
];

export function enumerateMonthsBetween(startYM: string, endYM: string): string[] {
  const [sy, sm] = startYM.split('-').map(Number);
  const [ey, em] = endYM.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const result: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 120) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    guard++;
  }
  return result;
}

export function addMonths(yearMonth: string, offset: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + offset;
  const ny = Math.floor(totalMonths / 12);
  const nm = (totalMonths % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function filterSales(sales: JoinedSaleRecord[], filters: DashboardFilters): JoinedSaleRecord[] {
  return sales.filter((s) => {
    if (filters.startMonth !== 'ALL' && s.yearMonth < filters.startMonth) return false;
    if (filters.endMonth !== 'ALL' && s.yearMonth > filters.endMonth) return false;
    if (filters.category !== 'ALL') {
      const cat = s.category ?? 'Sem Categoria';
      if (cat !== filters.category) return false;
    }
    if (filters.productId !== 'ALL' && s.productId !== filters.productId) return false;
    return true;
  });
}

export function computeMonthlyAggregates(
  sales: JoinedSaleRecord[],
  monthRange?: string[]
): MonthlyAggregate[] {
  if (sales.length === 0) return [];

  const sortedYMs = Array.from(new Set(sales.map((s) => s.yearMonth))).sort();
  const months = monthRange && monthRange.length > 0
    ? monthRange
    : enumerateMonthsBetween(sortedYMs[0], sortedYMs[sortedYMs.length - 1]);

  const map = new Map<
    string,
    { qty: number; rev: number; hasRev: boolean; orderIds: Set<string>; rowCount: number; products: Set<string> }
  >();

  for (const ym of months) {
    map.set(ym, { qty: 0, rev: 0, hasRev: false, orderIds: new Set(), rowCount: 0, products: new Set() });
  }

  for (const s of sales) {
    const bucket = map.get(s.yearMonth);
    if (!bucket) continue;
    bucket.qty += s.quantity;
    if (s.totalRevenue !== null) {
      bucket.rev += s.totalRevenue;
      bucket.hasRev = true;
    }
    if (s.saleId) bucket.orderIds.add(s.saleId);
    bucket.rowCount++;
    bucket.products.add(s.productId);
  }

  const aggregates: MonthlyAggregate[] = [];
  months.forEach((ym, idx) => {
    const b = map.get(ym)!;
    const prev = idx > 0 ? aggregates[idx - 1] : null;
    const rev = b.hasRev ? b.rev : b.qty === 0 && sales.some((s) => s.totalRevenue !== null) ? 0 : null;

    const momQtyGrowthPct =
      prev && prev.quantity > 0 ? ((b.qty - prev.quantity) / prev.quantity) * 100 : null;
    const momRevGrowthPct =
      prev && prev.revenue !== null && prev.revenue > 0 && rev !== null
        ? ((rev - prev.revenue) / prev.revenue) * 100
        : null;

    aggregates.push({
      yearMonth: ym,
      label: formatYearMonthLabel(ym),
      quantity: b.qty,
      revenue: rev,
      ordersCount: b.orderIds.size > 0 ? b.orderIds.size : b.rowCount,
      activeProductsCount: b.products.size,
      momQtyGrowthPct,
      momRevGrowthPct,
    });
  });

  return aggregates;
}

export function computeWeekdayAggregates(sales: JoinedSaleRecord[]): WeekdayAggregate[] {
  const totalQty = sales.reduce((acc, s) => acc + s.quantity, 0);
  const hasAnyRev = sales.some((s) => s.totalRevenue !== null);

  return WEEKDAY_NAMES.map((w) => {
    const subset = sales.filter((s) => s.dayOfWeek === w.dayIndex);
    const qty = subset.reduce((acc, s) => acc + s.quantity, 0);
    const rev = hasAnyRev ? subset.reduce((acc, s) => acc + (s.totalRevenue ?? 0), 0) : null;
    const orderIds = new Set(subset.map((s) => s.saleId).filter(Boolean));
    return {
      dayIndex: w.dayIndex,
      dayName: w.dayName,
      shortName: w.shortName,
      quantity: qty,
      revenue: rev,
      ordersCount: orderIds.size > 0 ? orderIds.size : subset.length,
      sharePct: totalQty > 0 ? (qty / totalQty) * 100 : 0,
    };
  });
}

export function computeCategoryAggregates(sales: JoinedSaleRecord[]): CategoryAggregate[] {
  const hasAnyRev = sales.some((s) => s.totalRevenue !== null);
  const map = new Map<string, { qty: number; rev: number; products: Set<string> }>();

  for (const s of sales) {
    const cat = s.category ?? 'Sem Categoria';
    const entry = map.get(cat) ?? { qty: 0, rev: 0, products: new Set() };
    entry.qty += s.quantity;
    entry.rev += s.totalRevenue ?? 0;
    entry.products.add(s.productId);
    map.set(cat, entry);
  }

  const totalMetric = Array.from(map.values()).reduce(
    (acc, v) => acc + (hasAnyRev ? v.rev : v.qty),
    0
  );

  return Array.from(map.entries())
    .map(([category, v]) => ({
      category,
      quantity: v.qty,
      revenue: hasAnyRev ? v.rev : null,
      productsCount: v.products.size,
      sharePct: totalMetric > 0 ? ((hasAnyRev ? v.rev : v.qty) / totalMetric) * 100 : 0,
    }))
    .sort((a, b) => ((b.revenue ?? b.quantity) - (a.revenue ?? a.quantity)));
}

export function computeProductAnalytics(
  products: ProductRecord[],
  sales: JoinedSaleRecord[],
  months: string[],
  filters: DashboardFilters
): ProductAnalytics[] {
  const hasAnyRev = sales.some((s) => s.totalRevenue !== null);
  const prodCatalogMap = new Map<string, ProductRecord>();
  products.forEach((p) => prodCatalogMap.set(p.productId, p));

  // Include catalog products matching category/product filter, plus any orphan SKUs in sales
  const allRelevantIds = new Set<string>();
  products.forEach((p) => {
    const cat = p.category ?? 'Sem Categoria';
    if (filters.category !== 'ALL' && cat !== filters.category) return;
    if (filters.productId !== 'ALL' && p.productId !== filters.productId) return;
    allRelevantIds.add(p.productId);
  });
  sales.forEach((s) => allRelevantIds.add(s.productId));

  const salesByProd = new Map<string, JoinedSaleRecord[]>();
  for (const s of sales) {
    const list = salesByProd.get(s.productId) ?? [];
    list.push(s);
    salesByProd.set(s.productId, list);
  }

  const numMonths = Math.max(1, months.length);
  const rawList: Omit<ProductAnalytics, 'revenueSharePct' | 'cumulativeSharePct' | 'abcClass'>[] = [];

  for (const pid of allRelevantIds) {
    const catProd = prodCatalogMap.get(pid);
    const prodSales = salesByProd.get(pid) ?? [];

    const productName = catProd?.productName ?? prodSales[0]?.productName ?? `SKU ${pid}`;
    const category = catProd?.category ?? prodSales[0]?.category ?? 'Sem Categoria';

    const monthlySeries = months.map((ym) => {
      const mSales = prodSales.filter((s) => s.yearMonth === ym);
      const q = mSales.reduce((a, b) => a + b.quantity, 0);
      const r = hasAnyRev ? mSales.reduce((a, b) => a + (b.totalRevenue ?? 0), 0) : null;
      return { yearMonth: ym, quantity: q, revenue: r };
    });

    const totalQuantity = prodSales.reduce((a, b) => a + b.quantity, 0);
    const totalRevenue = hasAnyRev ? prodSales.reduce((a, b) => a + (b.totalRevenue ?? 0), 0) : null;
    const orderIds = new Set(prodSales.map((s) => s.saleId).filter(Boolean));
    const orderCount = orderIds.size > 0 ? orderIds.size : prodSales.length;
    const activeMonths = monthlySeries.filter((m) => m.quantity > 0).length;

    const monthlyAvgQuantity = totalQuantity / numMonths;
    const monthlyAvgRevenue = totalRevenue !== null ? totalRevenue / numMonths : null;

    const mean = monthlyAvgQuantity;
    const variance =
      monthlySeries.reduce((acc, m) => acc + Math.pow(m.quantity - mean, 2), 0) / numMonths;
    const stdDevMonthlyQty = Math.sqrt(variance);

    // Trend comparison: second half vs first half of available period
    let growthRatePct: number | null = null;
    let trendDirection: ProductAnalytics['trendDirection'] = 'insuficiente';

    if (months.length >= 4 && activeMonths >= 2) {
      const mid = Math.floor(months.length / 2);
      const firstHalfSum = monthlySeries.slice(0, mid).reduce((a, b) => a + b.quantity, 0);
      const secondHalfSum = monthlySeries.slice(mid).reduce((a, b) => a + b.quantity, 0);
      const firstHalfAvg = firstHalfSum / mid;
      const secondHalfAvg = secondHalfSum / (months.length - mid);

      if (firstHalfAvg > 0) {
        growthRatePct = ((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 100;
        if (growthRatePct >= 12) trendDirection = 'crescente';
        else if (growthRatePct <= -12) trendDirection = 'queda';
        else trendDirection = 'estavel';
      } else if (secondHalfAvg > 0) {
        growthRatePct = 100;
        trendDirection = 'crescente';
      }
    }

    rawList.push({
      productId: pid,
      productName,
      category,
      unitPrice: catProd?.unitPrice ?? prodSales[0]?.unitPrice ?? null,
      costPrice: catProd?.costPrice ?? null,
      currentStock: catProd?.currentStock ?? null,
      leadTimeDays: catProd?.leadTimeDays ?? null,
      totalQuantity,
      totalRevenue,
      orderCount,
      activeMonths,
      monthlySeries,
      monthlyAvgQuantity,
      monthlyAvgRevenue,
      stdDevMonthlyQty,
      growthRatePct,
      trendDirection,
    });
  }

  // Sort descending by revenue (or quantity if revenue unavailable) for ABC Pareto
  rawList.sort((a, b) => {
    const valA = hasAnyRev ? (a.totalRevenue ?? 0) : a.totalQuantity;
    const valB = hasAnyRev ? (b.totalRevenue ?? 0) : b.totalQuantity;
    return valB - valA || b.totalQuantity - a.totalQuantity;
  });

  const grandTotalMetric = rawList.reduce(
    (acc, p) => acc + (hasAnyRev ? (p.totalRevenue ?? 0) : p.totalQuantity),
    0
  );

  let cumulative = 0;
  return rawList.map((p) => {
    const metric = hasAnyRev ? (p.totalRevenue ?? 0) : p.totalQuantity;
    const sharePct = grandTotalMetric > 0 ? (metric / grandTotalMetric) * 100 : 0;
    cumulative += sharePct;
    let abcClass: 'A' | 'B' | 'C' = 'C';
    if (metric > 0) {
      if (cumulative <= 80.5) abcClass = 'A';
      else if (cumulative <= 95.5) abcClass = 'B';
      else abcClass = 'C';
    }

    return {
      ...p,
      revenueSharePct: sharePct,
      cumulativeSharePct: Math.min(100, cumulative),
      abcClass,
    };
  });
}

export function computeDashboardKPIs(
  products: ProductRecord[],
  sales: JoinedSaleRecord[],
  monthly: MonthlyAggregate[],
  weekdays: WeekdayAggregate[],
  productAnalytics: ProductAnalytics[],
  quality: DataQualityReport
): DashboardKPIs {
  const hasAnyRev = sales.some((s) => s.totalRevenue !== null);
  const totalRevenue = hasAnyRev ? sales.reduce((a, b) => a + (b.totalRevenue ?? 0), 0) : null;
  const totalUnitsSold = sales.reduce((a, b) => a + b.quantity, 0);
  const distinctProductsSold = new Set(sales.map((s) => s.productId)).size;

  let averageTicket: number | null = null;
  let averageTicketBasis: DashboardKPIs['averageTicketBasis'] = 'unavailable';

  if (totalRevenue !== null && sales.length > 0) {
    if (quality.hasSaleId) {
      const uniqueOrders = new Set(sales.map((s) => s.saleId).filter(Boolean)).size;
      if (uniqueOrders > 0) {
        averageTicket = totalRevenue / uniqueOrders;
        averageTicketBasis = 'order_id';
      }
    } else {
      averageTicket = totalRevenue / sales.length;
      averageTicketBasis = 'transaction_row';
    }
  }

  const soldProducts = productAnalytics
    .filter((p) => p.totalQuantity > 0)
    .sort((a, b) => b.totalQuantity - a.totalQuantity);

  const bestSellingProduct = soldProducts.length > 0
    ? {
        productId: soldProducts[0].productId,
        productName: soldProducts[0].productName,
        quantity: soldProducts[0].totalQuantity,
        revenue: soldProducts[0].totalRevenue,
      }
    : null;

  const worstSellingProduct = soldProducts.length > 0
    ? {
        productId: soldProducts[soldProducts.length - 1].productId,
        productName: soldProducts[soldProducts.length - 1].productName,
        quantity: soldProducts[soldProducts.length - 1].totalQuantity,
        revenue: soldProducts[soldProducts.length - 1].totalRevenue,
      }
    : null;

  let salesGrowthPct: number | null = null;
  let salesGrowthLabel = 'Período insuficiente';

  if (monthly.length >= 4) {
    const mid = Math.floor(monthly.length / 2);
    const firstSum = monthly.slice(0, mid).reduce((a, b) => a + b.quantity, 0);
    const secondSum = monthly.slice(mid).reduce((a, b) => a + b.quantity, 0);
    const firstAvg = firstSum / mid;
    const secondAvg = secondSum / (monthly.length - mid);
    if (firstAvg > 0) {
      salesGrowthPct = ((secondAvg - firstAvg) / firstAvg) * 100;
      salesGrowthLabel = '2ª metade vs. 1ª metade do período';
    }
  } else if (monthly.length >= 2) {
    const first = monthly[0].quantity;
    const last = monthly[monthly.length - 1].quantity;
    if (first > 0) {
      salesGrowthPct = ((last - first) / first) * 100;
      salesGrowthLabel = `${monthly[monthly.length - 1].label} vs. ${monthly[0].label}`;
    }
  }

  const monthCount = Math.max(1, monthly.length);
  const monthlyAverageUnits = totalUnitsSold / monthCount;
  const monthlyAverageRevenue = totalRevenue !== null ? totalRevenue / monthCount : null;

  const sortedMonths = [...monthly].sort((a, b) => b.quantity - a.quantity);
  const peakMonth = sortedMonths[0] ?? null;
  const troughMonth = sortedMonths[sortedMonths.length - 1] ?? null;

  const activeWeekdays = weekdays.filter((w) => w.quantity > 0).sort((a, b) => b.quantity - a.quantity);
  const peakWeekday = activeWeekdays[0] ?? null;
  const troughWeekday = activeWeekdays[activeWeekdays.length - 1] ?? null;

  return {
    totalRevenue,
    totalUnitsSold,
    distinctProductsSold,
    catalogTotalProducts: products.length,
    averageTicket,
    averageTicketBasis,
    bestSellingProduct,
    worstSellingProduct,
    salesGrowthPct,
    salesGrowthLabel,
    monthlyAverageUnits,
    monthlyAverageRevenue,
    peakMonth,
    troughMonth,
    peakWeekday,
    troughWeekday,
  };
}

// ==========================================
// MACHINE LEARNING DEMAND FORECASTING ENGINE
// ==========================================

function fitLinearRegression(values: number[]): { intercept: number; slope: number; predict: (t: number) => number } {
  const n = values.length;
  if (n === 0) return { intercept: 0, slope: 0, predict: () => 0 };
  if (n === 1) return { intercept: values[0], slope: 0, predict: () => values[0] };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  return {
    intercept,
    slope,
    predict: (t: number) => Math.max(0, intercept + slope * t),
  };
}

function fitMovingAverage(values: number[], window = 3): { forecastNext: (h: number) => number; fitted: (number | null)[] } {
  const k = Math.min(window, values.length);
  const fitted: (number | null)[] = values.map((_, idx) => {
    if (idx === 0) return null;
    const start = Math.max(0, idx - k);
    const slice = values.slice(start, idx);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });

  const lastSlice = values.slice(-k);
  const avg = lastSlice.length > 0 ? lastSlice.reduce((a, b) => a + b, 0) / lastSlice.length : 0;

  return {
    fitted,
    forecastNext: () => Math.max(0, avg),
  };
}

function fitDampedHolt(values: number[]): {
  alpha: number;
  beta: number;
  phi: number;
  fitted: (number | null)[];
  forecastNext: (h: number) => number;
} {
  const n = values.length;
  if (n < 3) {
    const avg = n > 0 ? values.reduce((a, b) => a + b, 0) / n : 0;
    return {
      alpha: 0.4,
      beta: 0.2,
      phi: 0.85,
      fitted: values.map(() => avg),
      forecastNext: () => Math.max(0, avg),
    };
  }

  let bestAlpha = 0.4;
  let bestBeta = 0.2;
  const phi = 0.85;
  let bestSSE = Infinity;

  const alphas = [0.2, 0.35, 0.5, 0.65, 0.8];
  const betas = [0.05, 0.15, 0.3, 0.45];

  for (const alpha of alphas) {
    for (const beta of betas) {
      let level = values[0];
      let trend = values[1] - values[0];
      let sse = 0;

      for (let t = 1; t < n; t++) {
        const pred = Math.max(0, level + phi * trend);
        const err = values[t] - pred;
        sse += err * err;

        const prevLevel = level;
        level = alpha * values[t] + (1 - alpha) * (level + phi * trend);
        trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
      }

      if (sse < bestSSE) {
        bestSSE = sse;
        bestAlpha = alpha;
        bestBeta = beta;
      }
    }
  }

  // Run final fit with best params
  let level = values[0];
  let trend = values[1] - values[0];
  const fitted: (number | null)[] = [null];

  for (let t = 1; t < n; t++) {
    const pred = Math.max(0, level + phi * trend);
    fitted.push(pred);
    const prevLevel = level;
    level = bestAlpha * values[t] + (1 - bestAlpha) * (level + phi * trend);
    trend = bestBeta * (level - prevLevel) + (1 - bestBeta) * phi * trend;
  }

  const finalLevel = level;
  const finalTrend = trend;

  return {
    alpha: bestAlpha,
    beta: bestBeta,
    phi,
    fitted,
    forecastNext: (h: number) => {
      let dampSum = 0;
      for (let i = 1; i <= h; i++) {
        dampSum += Math.pow(phi, i);
      }
      return Math.max(0, finalLevel + dampSum * finalTrend);
    },
  };
}

function calcErrorMetrics(actuals: number[], preds: number[]): { mae: number; rmse: number; mape: number | null } {
  const n = actuals.length;
  if (n === 0) return { mae: 0, rmse: 0, mape: null };

  let absSum = 0;
  let sqSum = 0;
  let mapeSum = 0;
  let mapeCount = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    if (actuals[i] > 0) {
      mapeSum += Math.abs(err) / actuals[i];
      mapeCount++;
    }
  }

  return {
    mae: absSum / n,
    rmse: Math.sqrt(sqSum / n),
    mape: mapeCount > 0 ? (mapeSum / mapeCount) * 100 : null,
  };
}

export function computeDemandForecast(
  monthly: MonthlyAggregate[],
  productAnalytics: ProductAnalytics[],
  horizonMonths = 3
): DemandForecastSummary {
  const values = monthly.map((m) => m.quantity);
  const n = values.length;
  const sufficientAggregateHistory = n >= 4;

  // Walk-forward expanding window validation when n >= 6
  const valSteps = n >= 6 ? Math.min(4, n - 3) : n >= 4 ? n - 3 : 0;
  const actualVal: number[] = [];
  const maValPreds: number[] = [];
  const lrValPreds: number[] = [];
  const holtValPreds: number[] = [];
  const ensValPreds: number[] = [];

  for (let step = 0; step < valSteps; step++) {
    const trainEnd = n - valSteps + step;
    const trainSlice = values.slice(0, trainEnd);
    const maM = fitMovingAverage(trainSlice, 3);
    const lrM = fitLinearRegression(trainSlice);
    const holtM = fitDampedHolt(trainSlice);

    const pMa = maM.forecastNext(1);
    const pLr = lrM.predict(trainEnd);
    const pHolt = holtM.forecastNext(1);
    const pEns = 0.45 * pHolt + 0.35 * pLr + 0.2 * pMa;

    actualVal.push(values[trainEnd]);
    maValPreds.push(pMa);
    lrValPreds.push(pLr);
    holtValPreds.push(pHolt);
    ensValPreds.push(pEns);
  }

  const maFit = fitMovingAverage(values, 3);
  const lrFit = fitLinearRegression(values);
  const holtFit = fitDampedHolt(values);

  const modelMetrics: ModelEvaluationMetrics[] = [];
  const buildMetrics = (
    method: ForecastMethodId,
    label: string,
    description: string,
    valPreds: number[]
  ): ModelEvaluationMetrics => {
    if (valSteps > 0) {
      const m = calcErrorMetrics(actualVal, valPreds);
      return { method, label, description, mae: m.mae, rmse: m.rmse, mape: m.mape, backtestPoints: valSteps };
    }
    return { method, label, description, mae: null, rmse: null, mape: null, backtestPoints: 0 };
  };

  const mHolt = buildMetrics(
    'holt_damped',
    'Suavização Exponencial de Holt (Tendência Amortecida)',
    'Capta nível recente e tendência com amortecimento progressivo para evitar extrapolações exageradas.',
    holtValPreds
  );
  const mLr = buildMetrics(
    'linear_trend',
    'Regressão Linear (Mínimos Quadrados)',
    'Modela a inclinação linear global das vendas ao longo dos meses disponíveis.',
    lrValPreds
  );
  const mMa = buildMetrics(
    'moving_average',
    'Média Móvel Simples (3 meses)',
    'Modelo de referência (baseline) baseado na média dos últimos 3 meses.',
    maValPreds
  );
  const mEns = buildMetrics(
    'ensemble',
    'Modelo Combinado (Ensemble)',
    'Combinação ponderada entre Holt Amortecido (45%), Regressão Linear (35%) e Média Móvel (20%).',
    ensValPreds
  );

  modelMetrics.push(mEns, mHolt, mLr, mMa);

  // Pick lowest RMSE model among evaluated ones
  let recommendedMethod: ForecastMethodId = sufficientAggregateHistory ? 'ensemble' : 'moving_average';
  if (valSteps > 0) {
    const sorted = [...modelMetrics]
      .filter((m) => m.rmse !== null)
      .sort((a, b) => (a.rmse ?? Infinity) - (b.rmse ?? Infinity));
    if (sorted.length > 0) recommendedMethod = sorted[0].method;
  }

  // Estimate residual RMSE for confidence intervals
  const recMetric = modelMetrics.find((m) => m.method === recommendedMethod);
  const baseRMSE = recMetric?.rmse ?? (values.length > 1
    ? Math.sqrt(values.reduce((acc, v) => acc + Math.pow(v - (values.reduce((a, b) => a + b, 0) / n), 2), 0) / n)
    : 0);

  // Average unit revenue from historical months (to project revenue if available)
  const totalHistQty = monthly.reduce((a, b) => a + b.quantity, 0);
  const hasRev = monthly.some((m) => m.revenue !== null);
  const totalHistRev = hasRev ? monthly.reduce((a, b) => a + (b.revenue ?? 0), 0) : null;
  const avgRevPerUnit = totalHistRev !== null && totalHistQty > 0 ? totalHistRev / totalHistQty : null;

  const timeline: ForecastPoint[] = monthly.map((m, idx) => {
    const maVal = maFit.fitted[idx];
    const lrVal = idx >= 1 ? lrFit.predict(idx) : null;
    const holtVal = holtFit.fitted[idx];
    const ensVal =
      maVal !== null && lrVal !== null && holtVal !== null
        ? 0.45 * holtVal + 0.35 * lrVal + 0.2 * maVal
        : null;

    return {
      yearMonth: m.yearMonth,
      label: m.label,
      actualQty: m.quantity,
      actualRevenue: m.revenue,
      movingAverageQty: maVal !== null ? Math.round(maVal) : null,
      linearTrendQty: lrVal !== null ? Math.round(lrVal) : null,
      holtQty: holtVal !== null ? Math.round(holtVal) : null,
      ensembleQty: ensVal !== null ? Math.round(ensVal) : null,
      forecastLowerQty: null,
      forecastUpperQty: null,
      predictedRevenue: null,
      isForecast: false,
    };
  });

  const lastYM = monthly.length > 0 ? monthly[monthly.length - 1].yearMonth : '2022-12';
  let totalPredicted3MUnits = 0;

  for (let h = 1; h <= horizonMonths; h++) {
    const ym = addMonths(lastYM, h);
    const pMa = maFit.forecastNext(h);
    const pLr = lrFit.predict(n - 1 + h);
    const pHolt = holtFit.forecastNext(h);
    const pEns = 0.45 * pHolt + 0.35 * pLr + 0.2 * pMa;

    const selectedVal =
      recommendedMethod === 'holt_damped'
        ? pHolt
        : recommendedMethod === 'linear_trend'
          ? pLr
          : recommendedMethod === 'moving_average'
            ? pMa
            : pEns;

    const margin = 1.645 * baseRMSE * Math.sqrt(h * 0.65);
    const roundedEns = Math.round(pEns);
    totalPredicted3MUnits += Math.round(selectedVal);

    timeline.push({
      yearMonth: ym,
      label: formatYearMonthLabel(ym),
      actualQty: null,
      actualRevenue: null,
      movingAverageQty: Math.round(pMa),
      linearTrendQty: Math.round(pLr),
      holtQty: Math.round(pHolt),
      ensembleQty: roundedEns,
      forecastLowerQty: Math.max(0, Math.round(selectedVal - margin)),
      forecastUpperQty: Math.round(selectedVal + margin),
      predictedRevenue: avgRevPerUnit !== null ? Math.round(selectedVal) * avgRevPerUnit : null,
      isForecast: true,
    });
  }

  const totalPredicted3MRevenue = avgRevPerUnit !== null ? totalPredicted3MUnits * avgRevPerUnit : null;
  const avgMonthlyPredictedUnits = totalPredicted3MUnits / horizonMonths;

  const recent3M = values.slice(-Math.min(3, n));
  const recent3MAvg = recent3M.length > 0 ? recent3M.reduce((a, b) => a + b, 0) / recent3M.length : 0;
  const expectedChangeVsLast3MAvgPct =
    recent3MAvg > 0 ? ((avgMonthlyPredictedUnits - recent3MAvg) / recent3MAvg) * 100 : null;

  // Individual product forecasts
  const productForecasts: ProductForecast[] = productAnalytics
    .filter((p) => p.totalQuantity > 0)
    .map((p) => {
      const series = p.monthlySeries.map((s) => s.quantity);
      const pn = series.length;
      const sufficientHistory = p.activeMonths >= 3 && pn >= 4;

      const pLr = fitLinearRegression(series);
      const pHolt = fitDampedHolt(series);
      const pMa = fitMovingAverage(series, 3);

      // Simple in-sample error on active window for product transparency
      let mae: number | null = null;
      let rmse: number | null = null;
      if (sufficientHistory && pn >= 5) {
        const evalActuals: number[] = [];
        const evalPreds: number[] = [];
        for (let i = 3; i < pn; i++) {
          const sub = series.slice(0, i);
          const subHolt = fitDampedHolt(sub);
          const subMa = fitMovingAverage(sub, 3);
          evalActuals.push(series[i]);
          evalPreds.push(0.6 * subHolt.forecastNext(1) + 0.4 * subMa.forecastNext(1));
        }
        const err = calcErrorMetrics(evalActuals, evalPreds);
        mae = err.mae;
        rmse = err.rmse;
      }

      const prodRMSE = rmse ?? p.stdDevMonthlyQty;
      const next3Months: ProductForecast['next3Months'] = [];
      let totalNext3 = 0;

      for (let h = 1; h <= horizonMonths; h++) {
        const ym = addMonths(lastYM, h);
        let rawPred: number;
        if (sufficientHistory) {
          const hVal = pHolt.forecastNext(h);
          const lVal = pLr.predict(pn - 1 + h);
          const mVal = pMa.forecastNext(h);
          rawPred = 0.5 * hVal + 0.25 * lVal + 0.25 * mVal;
        } else {
          rawPred = p.monthlyAvgQuantity;
        }
        const predQty = Math.max(0, Math.round(rawPred));
        const band = 1.28 * prodRMSE * Math.sqrt(h * 0.6);
        totalNext3 += predQty;

        next3Months.push({
          yearMonth: ym,
          label: formatYearMonthLabel(ym),
          predictedQty: predQty,
          lowerQty: Math.max(0, Math.round(predQty - band)),
          upperQty: Math.round(predQty + band),
        });
      }

      const recentProd3 = series.slice(-Math.min(3, pn));
      const recentProdAvg = recentProd3.length > 0 ? recentProd3.reduce((a, b) => a + b, 0) / recentProd3.length : 0;
      const changePct =
        recentProdAvg > 0 ? (((totalNext3 / horizonMonths) - recentProdAvg) / recentProdAvg) * 100 : null;

      return {
        productId: p.productId,
        productName: p.productName,
        category: p.category,
        sufficientHistory,
        activeMonths: p.activeMonths,
        historicalAvgMonthlyQty: p.monthlyAvgQuantity,
        trendSlopePerMonth: pLr.slope,
        mae,
        rmse,
        next3Months,
        totalNext3MonthsQty: totalNext3,
        changeVsRecentAvgPct: changePct,
        note: sufficientHistory
          ? `Histórico de ${p.activeMonths} meses ativos permite modelagem de tendência amortecida.`
          : `Histórico reduzido (${p.activeMonths} mês(es) ativo(s)): projeção conservadora baseada na média histórica.`,
      };
    });

  const methodologicalNotes: string[] = [
    'Os modelos operam sobre séries temporais mensais agregadas e por SKU, sem assumir sazonalidade anual fechada.',
    valSteps > 0
      ? `Avaliação de erro (MAE, RMSE e MAPE) executada via validação temporal walk-forward nos últimos ${valSteps} meses da base.`
      : 'Série inferior a 4 meses: métricas de validação walk-forward indisponíveis; utilizada Média Móvel como referência.',
    'O modelo de Holt com tendência amortecida (phi = 0,85) evita que picos isolados de fim de ano gerem projeções lineares irreais no 1º trimestre.',
  ];

  const limitations: string[] = [
    'Sazonalidade anual não comprovada: com apenas 12 meses de histórico (ano de 2022), não é estatisticamente possível confirmar ciclos sazonais recorrentes (são necessários ao menos 24 meses para decomposição sazonal robusta como Prophet/SARIMA anual).',
    'Fatores exógenos (campanhas promocionais, variação de preços, rupturas passadas de estoque não registradas e mudanças macroeconômicas) não estão presentes na base.',
    'Receita projetada utiliza o preço médio realizado histórico, assumindo estabilidade na política de preços e mix de produtos.',
  ];

  return {
    horizonMonths,
    sufficientAggregateHistory,
    recommendedMethod,
    modelMetrics,
    timeline,
    totalPredicted3MUnits,
    totalPredicted3MRevenue,
    avgMonthlyPredictedUnits,
    expectedChangeVsLast3MAvgPct,
    productForecasts,
    methodologicalNotes,
    limitations,
  };
}

// ==========================================
// INVENTORY OPTIMIZATION & SMART ALERTS
// ==========================================

export function computeStockOptimization(
  productAnalytics: ProductAnalytics[],
  forecast: DemandForecastSummary,
  quality: DataQualityReport
): StockOptimizationItem[] {
  const forecastMap = new Map<string, ProductForecast>();
  forecast.productForecasts.forEach((pf) => forecastMap.set(pf.productId, pf));

  return productAnalytics.map((p) => {
    const pf = forecastMap.get(p.productId);
    const predictedNext3MTotal = pf ? pf.totalNext3MonthsQty : Math.round(p.monthlyAvgQuantity * 3);
    const predictedMonthlyDemand = predictedNext3MTotal / 3;
    const recentSlice = p.monthlySeries.slice(-Math.min(3, p.monthlySeries.length));
    const recent3MMonthlyDemand =
      recentSlice.length > 0 ? recentSlice.reduce((a, b) => a + b.quantity, 0) / recentSlice.length : 0;

    const missingOperationalFields: string[] = [];
    if (p.currentStock === null) missingOperationalFields.push('Estoque Atual');
    if (p.leadTimeDays === null) missingOperationalFields.push('Prazo de Reposição (Lead Time)');
    if (p.costPrice === null) missingOperationalFields.push('Custo Unitário');

    const dailyDemand = predictedMonthlyDemand / 30;
    const daysOfCoverage =
      p.currentStock !== null && dailyDemand > 0
        ? Math.round(p.currentStock / dailyDemand)
        : p.currentStock !== null && p.currentStock > 0 && dailyDemand === 0
          ? 999
          : null;

    // Z-score by ABC service level: A = 95% (1.65), B = 90% (1.28), C = 85% (1.04)
    const zScore = p.abcClass === 'A' ? 1.65 : p.abcClass === 'B' ? 1.28 : 1.04;

    let safetyStock: number | null = null;
    let reorderPoint: number | null = null;

    if (p.leadTimeDays !== null && p.leadTimeDays > 0) {
      safetyStock = Math.max(1, Math.ceil(zScore * p.stdDevMonthlyQty * Math.sqrt(p.leadTimeDays / 30)));
      reorderPoint = Math.ceil(dailyDemand * p.leadTimeDays + safetyStock);
    }

    // Suggested replenishment for next 30-day cycle + safety buffer (or 1-month predicted if no stock data)
    let suggestedReplenishmentQty = 0;
    let replenishmentNote = '';

    if (p.currentStock !== null) {
      const targetStock = Math.ceil(predictedMonthlyDemand + (safetyStock ?? Math.ceil(p.stdDevMonthlyQty * 0.8)));
      suggestedReplenishmentQty = Math.max(0, targetStock - p.currentStock);
      replenishmentNote =
        suggestedReplenishmentQty > 0
          ? `Repor ${formatNumber(suggestedReplenishmentQty)} un. para cobrir demanda mensal prevista + margem de segurança.`
          : 'Estoque atual cobre o próximo ciclo operacional.';
    } else {
      suggestedReplenishmentQty = Math.ceil(predictedMonthlyDemand);
      replenishmentNote =
        predictedMonthlyDemand > 0
          ? `Demanda mensal prevista de ${formatNumber(Math.ceil(predictedMonthlyDemand))} un. (confirmar saldo físico antes de comprar).`
          : 'Sem demanda prevista relevante.';
    }

    // Determine Stock Status honestly
    let status: StockOptimizationItem['status'] = 'adequado';
    let statusLabel = 'Operação Normal';

    if (p.totalQuantity === 0 || (p.monthlyAvgQuantity <= 1.5 && recent3MMonthlyDemand < 1)) {
      status = 'baixo_giro';
      statusLabel = 'Baixo Giro / Estagnado';
    } else if (p.currentStock !== null) {
      const effectiveLead = p.leadTimeDays ?? 15;
      if (reorderPoint !== null && p.currentStock <= reorderPoint) {
        status = 'ruptura_risco';
        statusLabel = 'Risco de Ruptura';
      } else if (daysOfCoverage !== null && daysOfCoverage < effectiveLead + 7) {
        status = 'ruptura_risco';
        statusLabel = 'Risco de Ruptura';
      } else if (daysOfCoverage !== null && daysOfCoverage > 120) {
        status = 'excesso_risco';
        statusLabel = 'Possível Excesso';
      } else {
        status = 'adequado';
        statusLabel = 'Cobertura Adequada';
      }
    } else {
      // Without currentStock, signal priority based on velocity & trend or mark insufficient operational data
      if (p.abcClass === 'A' && p.trendDirection === 'crescente') {
        status = 'ruptura_risco';
        statusLabel = 'Alta Pressão de Demanda (Monitorar Ruptura)';
      } else if (p.trendDirection === 'queda' && p.abcClass !== 'A') {
        status = 'excesso_risco';
        statusLabel = 'Desaceleração (Risco de Excesso se houver compra fixa)';
      } else if (!quality.hasCurrentStock) {
        status = 'dados_insuficientes';
        statusLabel = 'Sem Saldo Físico Informado';
      }
    }

    return {
      productId: p.productId,
      productName: p.productName,
      category: p.category,
      abcClass: p.abcClass,
      abcSharePct: p.revenueSharePct,
      avgMonthlyDemand: p.monthlyAvgQuantity,
      recent3MMonthlyDemand,
      predictedNext3MTotal,
      predictedMonthlyDemand,
      currentStock: p.currentStock,
      leadTimeDays: p.leadTimeDays,
      daysOfCoverage,
      safetyStock,
      reorderPoint,
      suggestedReplenishmentQty,
      replenishmentNote,
      status,
      statusLabel,
      missingOperationalFields,
    };
  });
}

export function generateSmartAlerts(
  products: ProductAnalytics[],
  stockItems: StockOptimizationItem[]
): SmartAlert[] {
  const alerts: SmartAlert[] = [];
  const stockMap = new Map<string, StockOptimizationItem>();
  stockItems.forEach((s) => stockMap.set(s.productId, s));

  for (const p of products) {
    const s = stockMap.get(p.productId);

    // 1. Growing demand
    if (p.growthRatePct !== null && p.growthRatePct >= 20 && p.totalQuantity >= 5) {
      alerts.push({
        id: `grow-${p.productId}`,
        type: 'demanda_crescente',
        typeLabel: 'Demanda Crescente',
        severity: p.abcClass === 'A' ? 'alta' : 'media',
        productId: p.productId,
        productName: p.productName,
        category: p.category,
        metricSummary: `${formatPercent(p.growthRatePct, true)} no período`,
        description: `O produto apresentou aceleração de ${formatPercent(p.growthRatePct, true)} entre a 1ª e a 2ª metade do histórico analisado (${formatNumber(p.totalQuantity)} un. vendidas).`,
        recommendation: 'Revisar planejamento de compras e ampliar cobertura para acompanhar a tendência de alta.',
      });
    }

    // 2. Sales drop
    if (p.growthRatePct !== null && p.growthRatePct <= -20 && p.totalQuantity >= 4) {
      alerts.push({
        id: `drop-${p.productId}`,
        type: 'queda_vendas',
        typeLabel: 'Queda nas Vendas',
        severity: p.abcClass === 'A' ? 'alta' : 'media',
        productId: p.productId,
        productName: p.productName,
        category: p.category,
        metricSummary: `${formatPercent(p.growthRatePct, true)} no período`,
        description: `Retração de ${formatPercent(Math.abs(p.growthRatePct))} nas vendas na metade final do período.`,
        recommendation: 'Investigar competitividade de preço, avaliação de clientes ou sazonalidade antes de novos pedidos.',
      });
    }

    if (s) {
      // 3. Stockout risk
      if (s.status === 'ruptura_risco') {
        alerts.push({
          id: `rupt-${p.productId}`,
          type: 'risco_ruptura',
          typeLabel: 'Possível Ruptura de Estoque',
          severity: 'alta',
          productId: p.productId,
          productName: p.productName,
          category: p.category,
          metricSummary:
            s.daysOfCoverage !== null
              ? `${s.daysOfCoverage} dias de cobertura`
              : `Curva ${s.abcClass} · Prev. ${formatNumber(Math.ceil(s.predictedMonthlyDemand))} un./mês`,
          description:
            s.currentStock !== null
              ? `Estoque atual (${formatNumber(s.currentStock)} un.) está abaixo ou próximo ao ponto crítico para a demanda prevista.`
              : `Item de alta criticidade (Classe ${s.abcClass}) com demanda crescente e sem controle de saldo físico na base.`,
          recommendation:
            s.suggestedReplenishmentQty > 0
              ? `Priorizar pedido de reposição de aproximadamente ${formatNumber(s.suggestedReplenishmentQty)} unidades.`
              : 'Validar saldo físico imediatamente no centro de distribuição.',
        });
      }

      // 4. Low turnover
      if (s.status === 'baixo_giro') {
        alerts.push({
          id: `low-${p.productId}`,
          type: 'baixo_giro',
          typeLabel: 'Baixo Giro de Produto',
          severity: 'informativa',
          productId: p.productId,
          productName: p.productName,
          category: p.category,
          metricSummary: `${formatNumber(p.monthlyAvgQuantity, 1)} un./mês`,
          description:
            p.totalQuantity === 0
              ? 'Produto consta no Cadastro de Produtos mas não registrou nenhuma venda no período analisado.'
              : `Movimentação média reduzida (${formatNumber(p.monthlyAvgQuantity, 1)} un./mês), podendo imobilizar capital.`,
          recommendation: 'Avaliar campanhas de liquidação, combos promocionais ou descontinuação do SKU.',
        });
      }

      // 5. Replenishment needed
      if (
        s.suggestedReplenishmentQty > 0 &&
        s.currentStock !== null &&
        s.reorderPoint !== null &&
        s.currentStock <= s.reorderPoint
      ) {
        alerts.push({
          id: `rep-${p.productId}`,
          type: 'necessidade_reposicao',
          typeLabel: 'Necessidade de Reposição',
          severity: s.abcClass === 'A' ? 'alta' : 'media',
          productId: p.productId,
          productName: p.productName,
          category: p.category,
          metricSummary: `Sugestão: +${formatNumber(s.suggestedReplenishmentQty)} un.`,
          description: `Saldo atual (${formatNumber(s.currentStock)} un.) atingiu o Ponto de Pedido (${formatNumber(s.reorderPoint)} un.).`,
          recommendation: `Emitir ordem de compra de ${formatNumber(s.suggestedReplenishmentQty)} un. considerando prazo de ${s.leadTimeDays} dias.`,
        });
      }
    }
  }

  // Sort by severity: alta -> media -> informativa
  const rank = { alta: 0, media: 1, informativa: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

// ==========================================
// EXECUTIVE REPORT GENERATOR
// ==========================================

export function generateExecutiveReport(
  kpis: DashboardKPIs,
  monthly: MonthlyAggregate[],
  weekdays: WeekdayAggregate[],
  categories: CategoryAggregate[],
  products: ProductAnalytics[],
  forecast: DemandForecastSummary,
  stockItems: StockOptimizationItem[],
  alerts: SmartAlert[],
  quality: DataQualityReport,
  isDemoData: boolean
): ExecutiveReportData {
  const periodLabel =
    monthly.length > 0
      ? `${formatYearMonthLong(monthly[0].yearMonth)} a ${formatYearMonthLong(monthly[monthly.length - 1].yearMonth)}`
      : 'Período analisado';

  // 1. Diagnóstico das vendas
  const salesDiagnosis: string[] = [
    `No período de ${periodLabel}, foram comercializadas ${formatNumber(kpis.totalUnitsSold)} unidades distribuídas em ${formatNumber(kpis.distinctProductsSold)} produtos ativos (de um catálogo total de ${formatNumber(kpis.catalogTotalProducts)} itens cadastrados).`,
  ];
  if (kpis.totalRevenue !== null) {
    salesDiagnosis.push(
      `O faturamento acumulado atingiu ${formatBRL(kpis.totalRevenue)}, com média mensal de ${formatBRL(kpis.monthlyAverageRevenue)} e ${formatNumber(kpis.monthlyAverageUnits, 1)} unidades/mês.`
    );
  }
  if (kpis.averageTicket !== null) {
    const basisTxt =
      kpis.averageTicketBasis === 'order_id'
        ? 'calculado sobre pedidos únicos identificados'
        : 'calculado por registro de venda (ausência de ID de pedido agrupador)';
    salesDiagnosis.push(`O ticket médio apurado foi de ${formatBRL(kpis.averageTicket)} (${basisTxt}).`);
  }
  if (kpis.salesGrowthPct !== null) {
    salesDiagnosis.push(
      `A variação consolidada (${kpis.salesGrowthLabel}) registrou ${formatPercent(kpis.salesGrowthPct, true)} em volume físico.`
    );
  }

  // 2. Produtos de maior e menor desempenho
  const topAndBottomPerformance: string[] = [];
  if (kpis.bestSellingProduct) {
    topAndBottomPerformance.push(
      `Líder em volume: "${kpis.bestSellingProduct.productName}" (${kpis.bestSellingProduct.productId}) com ${formatNumber(kpis.bestSellingProduct.quantity)} unidades vendidas${kpis.bestSellingProduct.revenue !== null ? ` (${formatBRL(kpis.bestSellingProduct.revenue)})` : ''}.`
    );
  }
  if (kpis.worstSellingProduct && kpis.worstSellingProduct.productId !== kpis.bestSellingProduct?.productId) {
    topAndBottomPerformance.push(
      `Menor saída entre os vendidos: "${kpis.worstSellingProduct.productName}" (${kpis.worstSellingProduct.productId}) com apenas ${formatNumber(kpis.worstSellingProduct.quantity)} unidade(s).`
    );
  }
  const classA = products.filter((p) => p.abcClass === 'A');
  const classAShare = classA.reduce((a, b) => a + b.revenueSharePct, 0);
  topAndBottomPerformance.push(
    `Concentração ABC (Pareto): ${classA.length} produto(s) Classe A respondem por ${formatPercent(classAShare)} do ${quality.revenueAvailable ? 'faturamento' : 'volume total'}.`
  );
  if (categories.length > 1) {
    topAndBottomPerformance.push(
      `Categoria principal: "${categories[0].category}" com ${formatPercent(categories[0].sharePct)} de participação.`
    );
  }

  // 3. Principais tendências identificadas
  const keyTrends: string[] = [];
  if (kpis.peakMonth && kpis.troughMonth) {
    keyTrends.push(
      `Pico mensal em ${kpis.peakMonth.label} (${formatNumber(kpis.peakMonth.quantity)} un.${kpis.peakMonth.revenue !== null ? ` · ${formatBRL(kpis.peakMonth.revenue)}` : ''}) e menor volume em ${kpis.troughMonth.label} (${formatNumber(kpis.troughMonth.quantity)} un.).`
    );
  }
  if (kpis.peakWeekday && kpis.troughWeekday) {
    keyTrends.push(
      `Padrão semanal: maior demanda em ${kpis.peakWeekday.dayName} (${formatPercent(kpis.peakWeekday.sharePct)} do volume) e menor movimento em ${kpis.troughWeekday.dayName} (${formatPercent(kpis.troughWeekday.sharePct)}).`
    );
  }
  const growingCount = alerts.filter((a) => a.type === 'demanda_crescente').length;
  const droppingCount = alerts.filter((a) => a.type === 'queda_vendas').length;
  keyTrends.push(
    `Dinâmica do portfólio: ${growingCount} SKU(s) em tendência de aceleração (>= +20%) e ${droppingCount} SKU(s) em retração relevante (<= -20%).`
  );

  // 4. Resultado da previsão de demanda
  const recModel = forecast.modelMetrics.find((m) => m.method === forecast.recommendedMethod);
  const forecastSummary: string[] = [
    `Para os próximos ${forecast.horizonMonths} meses, o modelo selecionado (${recModel?.label ?? 'Previsão'}) projeta uma demanda agregada de ${formatNumber(forecast.totalPredicted3MUnits)} unidades (média de ${formatNumber(forecast.avgMonthlyPredictedUnits, 0)} un./mês)${forecast.totalPredicted3MRevenue !== null ? `, com faturamento estimado em ${formatBRL(forecast.totalPredicted3MRevenue)}` : ''}.`,
  ];
  if (forecast.expectedChangeVsLast3MAvgPct !== null) {
    forecastSummary.push(
      `Essa projeção representa uma variação de ${formatPercent(forecast.expectedChangeVsLast3MAvgPct, true)} em relação à média mensal dos últimos 3 meses observados.`
    );
  }
  if (recModel && recModel.mae !== null && recModel.rmse !== null) {
    forecastSummary.push(
      `Precisão medida em validação temporal (backtest de ${recModel.backtestPoints} meses): MAE = ${formatNumber(recModel.mae, 1)} un. e RMSE = ${formatNumber(recModel.rmse, 1)} un.`
    );
  }

  // 5. Problemas identificados na gestão de estoque
  const ruptCount = stockItems.filter((s) => s.status === 'ruptura_risco').length;
  const lowTurnCount = stockItems.filter((s) => s.status === 'baixo_giro').length;
  const excessCount = stockItems.filter((s) => s.status === 'excesso_risco').length;

  const inventoryIssues: string[] = [
    `${ruptCount} produto(s) classificado(s) em risco de ruptura ou alta pressão de demanda, ${lowTurnCount} com baixo giro/estagnação e ${excessCount} com indício de excesso ou desaceleração.`,
  ];
  if (!quality.hasCurrentStock || !quality.hasLeadTime || !quality.hasCostPrice) {
    inventoryIssues.push(
      'Lacuna operacional crítica: a ausência de dados completos de estoque físico atual, prazo de reposição (lead time) e custo unitário impede o cálculo definitivo de Ponto de Pedido e imobilização financeira.'
    );
  }
  if (quality.catalogProductsWithoutSalesCount > 0) {
    inventoryIssues.push(
      `${quality.catalogProductsWithoutSalesCount} item(ns) do Cadastro de Produtos não tiveram nenhuma venda registrada no recorte analisado.`
    );
  }

  // 6. Recomendações estratégicas
  const strategicRecommendations: string[] = [
    `Priorizar nível de serviço (95%) e revisão semanal de reposição para os ${classA.length} produtos Classe A, evitando perda de faturamento nos dias de maior movimento (${kpis.peakWeekday?.dayName ?? 'meio da semana'}).`,
    'Executar ações promocionais ou kits com produtos de baixo giro para liberar capital de giro e espaço em armazenagem.',
    'Integrar o cadastro de produtos ao ERP/WMS para capturar diariamente saldo em estoque, lead time real por fornecedor e custo de aquisição (CMV).',
    'Recalibrar o modelo preditivo mensalmente com novos dados reais de 2023 para capturar desvios pós-sazonalidade de fim de ano.',
  ];

  // 7. Limitações dos dados e sugestões de melhorias
  const dataLimitationsAndImprovements: string[] = [
    ...forecast.limitations,
    ...quality.warnings,
    'Sugestão de evolução analítica: incluir histórico de preços praticados, registro de datas com falta de estoque (rupturas passadas censuram a demanda real) e extensão da série para 24+ meses.',
  ];

  return {
    generatedAt: new Date().toLocaleString('pt-BR'),
    dataSourceLabel: isDemoData
      ? 'Base Simulada de Demonstração (E-ComTech 2022)'
      : 'Bases Importadas pelo Usuário (Cadastro Produtos + Base Vendas)',
    periodLabel,
    salesDiagnosis,
    topAndBottomPerformance,
    keyTrends,
    forecastSummary,
    inventoryIssues,
    strategicRecommendations,
    dataLimitationsAndImprovements,
  };
}
