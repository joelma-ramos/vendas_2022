import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BellRing,
  Boxes,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  FilterX,
  LayoutDashboard,
  Menu,
  TrendingUp,
  X,
} from 'lucide-react';
import { DataImportView } from './components/DataImportView';
import { DemandForecastView } from './components/DemandForecastView';
import { ExecutiveReportView } from './components/ExecutiveReportView';
import { HistoricalAnalysisView } from './components/HistoricalAnalysisView';
import { InventoryOptimizationView } from './components/InventoryOptimizationView';
import { MainDashboardView } from './components/MainDashboardView';
import { SmartAlertsView } from './components/SmartAlertsView';
import type {
  DashboardFilters,
  DataQualityReport,
  JoinedSaleRecord,
  ProductColumnMapping,
  ProductRecord,
  RawDataset,
  SalesColumnMapping,
} from './types/bi';
import {
  computeCategoryAggregates,
  computeDashboardKPIs,
  computeDemandForecast,
  computeMonthlyAggregates,
  computeProductAnalytics,
  computeStockOptimization,
  computeWeekdayAggregates,
  enumerateMonthsBetween,
  filterSales,
  generateExecutiveReport,
  generateSmartAlerts,
} from './utils/analyticsEngine';
import {
  autoDetectProductMapping,
  autoDetectSalesMapping,
  processAndJoinDatasets,
} from './utils/dataIngestion';
import { createDemoDatasets } from './utils/demoData';
import { exportExecutiveSummaryPdf } from './utils/exportPdf';
import { exportFullReportExcel, exportProductsCSV } from './utils/exportReports';
import { formatYearMonthLabel } from './utils/formatters';

type NavTab =
  | 'import'
  | 'dashboard'
  | 'historical'
  | 'forecast'
  | 'inventory'
  | 'alerts'
  | 'report';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'import', label: 'Importação e Dados', icon: Database },
  { id: 'dashboard', label: 'Dashboard Principal', icon: LayoutDashboard },
  { id: 'historical', label: 'Análise Histórica', icon: BarChart3 },
  { id: 'forecast', label: 'Previsão de Demanda', icon: TrendingUp },
  { id: 'inventory', label: 'Otimização de Estoque', icon: Boxes },
  { id: 'alerts', label: 'Alertas Inteligentes', icon: BellRing },
  { id: 'report', label: 'Relatório Executivo', icon: FileText },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('import');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Raw uploaded datasets & mappings
  const [rawProducts, setRawProducts] = useState<RawDataset | null>(null);
  const [rawSales, setRawSales] = useState<RawDataset | null>(null);
  const [productMapping, setProductMapping] = useState<ProductColumnMapping | null>(null);
  const [salesMapping, setSalesMapping] = useState<SalesColumnMapping | null>(null);

  // Processed relational model
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [sales, setSales] = useState<JoinedSaleRecord[]>([]);
  const [quality, setQuality] = useState<DataQualityReport | null>(null);
  const [isDemoData, setIsDemoData] = useState(false);
  const [processingError, setProcessingError] = useState<string | null>(null);

  // Interactive Filters
  const [filters, setFilters] = useState<DashboardFilters>({
    startMonth: 'ALL',
    endMonth: 'ALL',
    category: 'ALL',
    productId: 'ALL',
  });

  const runJoinPipeline = (
    pRaw: RawDataset,
    sRaw: RawDataset,
    pMap: ProductColumnMapping,
    sMap: SalesColumnMapping,
    demoFlag: boolean,
    redirectToDashboard = false
  ) => {
    try {
      setProcessingError(null);
      const result = processAndJoinDatasets(pRaw, sRaw, pMap, sMap);
      setProducts(result.products);
      setSales(result.sales);
      setQuality(result.quality);
      setIsDemoData(demoFlag);
      setFilters({ startMonth: 'ALL', endMonth: 'ALL', category: 'ALL', productId: 'ALL' });
      if (redirectToDashboard) {
        setActiveTab('dashboard');
      }
    } catch (err) {
      setProcessingError(err instanceof Error ? err.message : 'Erro ao processar e cruzar as bases.');
    }
  };

  const handleProductsLoaded = (dataset: RawDataset) => {
    const autoMap = autoDetectProductMapping(dataset);
    setRawProducts(dataset);
    setProductMapping(autoMap);
    setIsDemoData(false);
    if (rawSales && salesMapping) {
      runJoinPipeline(dataset, rawSales, autoMap, salesMapping, false, true);
    }
  };

  const handleSalesLoaded = (dataset: RawDataset) => {
    const autoMap = autoDetectSalesMapping(dataset);
    setRawSales(dataset);
    setSalesMapping(autoMap);
    setIsDemoData(false);
    if (rawProducts && productMapping) {
      runJoinPipeline(rawProducts, dataset, productMapping, autoMap, false, true);
    }
  };

  const handleManualReprocess = () => {
    if (!rawProducts || !rawSales || !productMapping || !salesMapping) return;
    runJoinPipeline(rawProducts, rawSales, productMapping, salesMapping, isDemoData, true);
  };

  const handleLoadDemo = () => {
    const { rawProducts: demoP, rawSales: demoS } = createDemoDatasets();
    const pMap = autoDetectProductMapping(demoP);
    const sMap = autoDetectSalesMapping(demoS);
    setRawProducts(demoP);
    setRawSales(demoS);
    setProductMapping(pMap);
    setSalesMapping(sMap);
    runJoinPipeline(demoP, demoS, pMap, sMap, true, true);
  };

  const hasData = quality !== null && sales.length > 0;

  // Available filter options derived strictly from processed data
  const availableMonths = useMemo(() => {
    if (sales.length === 0) return [];
    const sorted = Array.from(new Set(sales.map((s) => s.yearMonth))).sort();
    return enumerateMonthsBetween(sorted[0], sorted[sorted.length - 1]);
  }, [sales]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.category ?? 'Sem Categoria'));
    sales.forEach((s) => set.add(s.category ?? 'Sem Categoria'));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [products, sales]);

  const availableProductsForFilter = useMemo(() => {
    const list = products.filter((p) => {
      if (filters.category === 'ALL') return true;
      return (p.category ?? 'Sem Categoria') === filters.category;
    });
    return list.sort((a, b) => a.productName.localeCompare(b.productName, 'pt-BR'));
  }, [products, filters.category]);

  // Core reactive analytical computations
  const filteredSales = useMemo(() => filterSales(sales, filters), [sales, filters]);

  const activeMonthRange = useMemo(() => {
    if (availableMonths.length === 0) return [];
    const start = filters.startMonth !== 'ALL' ? filters.startMonth : availableMonths[0];
    const end = filters.endMonth !== 'ALL' ? filters.endMonth : availableMonths[availableMonths.length - 1];
    if (start > end) return [start];
    return enumerateMonthsBetween(start, end);
  }, [availableMonths, filters.startMonth, filters.endMonth]);

  const analytics = useMemo(() => {
    if (!quality || filteredSales.length === 0) return null;

    const monthly = computeMonthlyAggregates(filteredSales, activeMonthRange);
    const weekdays = computeWeekdayAggregates(filteredSales);
    const categories = computeCategoryAggregates(filteredSales);
    const productAnalytics = computeProductAnalytics(products, filteredSales, activeMonthRange, filters);
    const kpis = computeDashboardKPIs(products, filteredSales, monthly, weekdays, productAnalytics, quality);
    const forecast = computeDemandForecast(monthly, productAnalytics, 3);
    const stockItems = computeStockOptimization(productAnalytics, forecast, quality);
    const alerts = generateSmartAlerts(productAnalytics, stockItems);
    const executive = generateExecutiveReport(
      kpis,
      monthly,
      weekdays,
      categories,
      productAnalytics,
      forecast,
      stockItems,
      alerts,
      quality,
      isDemoData
    );

    return {
      monthly,
      weekdays,
      categories,
      productAnalytics,
      kpis,
      forecast,
      stockItems,
      alerts,
      executive,
    };
  }, [quality, filteredSales, activeMonthRange, products, filters, isDemoData]);

  const handleExportExcel = () => {
    if (!analytics) return;
    exportFullReportExcel({
      kpis: analytics.kpis,
      monthly: analytics.monthly,
      products: analytics.productAnalytics,
      forecast: analytics.forecast,
      stockItems: analytics.stockItems,
      alerts: analytics.alerts,
      executive: analytics.executive,
    });
  };

  const handleExportCSV = () => {
    if (!analytics) return;
    exportProductsCSV(analytics.productAnalytics, analytics.stockItems);
  };

  const handleExportPDF = (): string | void => {
    if (!analytics) return;
    return exportExecutiveSummaryPdf(analytics.executive, analytics.kpis);
  };

  const filtersActive =
    filters.startMonth !== 'ALL' ||
    filters.endMonth !== 'ALL' ||
    filters.category !== 'ALL' ||
    filters.productId !== 'ALL';

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Painel';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation (Corporate Dark Blue) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1F3A] text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight text-white">
              E-Com<span className="text-sky-400">Tech</span>
            </span>
            <p className="text-[11px] text-slate-300/80 leading-none mt-0.5">
              Business Intelligence
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const alertCount = item.id === 'alerts' && analytics ? analytics.alerts.length : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#153560] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {alertCount !== null && alertCount > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-sky-300">
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-[11px] text-slate-300/80 space-y-1">
          <p className="font-medium text-slate-200">
            {hasData
              ? isDemoData
                ? 'Modo: Demonstração 2022'
                : 'Modo: Base Importada'
              : 'Aguardando importação'}
          </p>
          {quality && (
            <p className="font-mono tabular-nums text-slate-400">
              {quality.salesValidCount} vendas · {quality.productsValidCount} produtos
            </p>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left + Clean Export Actions Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-bold text-slate-900 whitespace-nowrap shrink-0">
                E-ComTech BI
              </span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-700 truncate">{currentNavLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {analytics ? (
              <>
                <button
                  type="button"
                  onClick={handleExportPDF}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-sky-600" />
                  Resumo Executivo (PDF)
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                  Exportar Excel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Testar com Base 2022
              </button>
            )}
          </div>
        </header>

        {/* Contextual Global Filter Bar (Visible on analytical views when data is loaded) */}
        {hasData && activeTab !== 'import' && (
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 no-print">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-500 whitespace-nowrap">De:</label>
                <select
                  value={filters.startMonth}
                  onChange={(e) => setFilters((f) => ({ ...f, startMonth: e.target.value }))}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                >
                  <option value="ALL">Início ({availableMonths[0] ? formatYearMonthLabel(availableMonths[0]) : '—'})</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatYearMonthLabel(ym)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-500 whitespace-nowrap">Até:</label>
                <select
                  value={filters.endMonth}
                  onChange={(e) => setFilters((f) => ({ ...f, endMonth: e.target.value }))}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                >
                  <option value="ALL">
                    Fim ({availableMonths[availableMonths.length - 1]
                      ? formatYearMonthLabel(availableMonths[availableMonths.length - 1])
                      : '—'})
                  </option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatYearMonthLabel(ym)}
                    </option>
                  ))}
                </select>
              </div>

              {quality?.hasCategory && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-500 whitespace-nowrap">Categoria:</label>
                  <select
                    value={filters.category}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, category: e.target.value, productId: 'ALL' }))
                    }
                    className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 max-w-[180px]"
                  >
                    <option value="ALL">Todas categorias</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-500 whitespace-nowrap">Produto:</label>
                <select
                  value={filters.productId}
                  onChange={(e) => setFilters((f) => ({ ...f, productId: e.target.value }))}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 max-w-[230px]"
                >
                  <option value="ALL">Todos os produtos ({availableProductsForFilter.length})</option>
                  {availableProductsForFilter.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.productId} — {p.productName}
                    </option>
                  ))}
                </select>
              </div>

              {filtersActive && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters({ startMonth: 'ALL', endMonth: 'ALL', category: 'ALL', productId: 'ALL' })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer whitespace-nowrap"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'import' && (
            <DataImportView
              rawProducts={rawProducts}
              rawSales={rawSales}
              productMapping={productMapping}
              salesMapping={salesMapping}
              quality={quality}
              isDemoData={isDemoData}
              onProductsLoaded={handleProductsLoaded}
              onSalesLoaded={handleSalesLoaded}
              onUpdateProductMapping={setProductMapping}
              onUpdateSalesMapping={setSalesMapping}
              onProcessData={handleManualReprocess}
              onLoadDemo={handleLoadDemo}
              processingError={processingError}
            />
          )}

          {activeTab !== 'import' && !hasData && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
              <Database className="w-10 h-10 text-sky-700 mx-auto" />
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                Nenhuma base de dados carregada ainda
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Importe os arquivos <strong>Cadastro Produtos</strong> e <strong>Base Vendas - 2022</strong> (Excel ou
                CSV) para gerar os indicadores, gráficos históricos, previsões de demanda e recomendações de estoque com
                dados reais.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('import')}
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg cursor-pointer"
                >
                  Ir para Importação de Arquivos
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Carregar Base Simulada 2022
                </button>
              </div>
            </div>
          )}

          {activeTab !== 'import' && hasData && !analytics && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto mt-6">
              <FilterX className="w-9 h-9 text-slate-400 mx-auto" />
              <h2 className="mt-3 text-base font-bold text-slate-900">
                Nenhuma venda encontrada para os filtros selecionados
              </h2>
              <p className="mt-1.5 text-xs text-slate-600">
                O recorte de período, categoria ou produto não possui transações registradas.
              </p>
              <button
                type="button"
                onClick={() =>
                  setFilters({ startMonth: 'ALL', endMonth: 'ALL', category: 'ALL', productId: 'ALL' })
                }
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
              >
                Restaurar Filtros
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && analytics && quality && (
            <MainDashboardView
              kpis={analytics.kpis}
              monthly={analytics.monthly}
              products={analytics.productAnalytics}
              quality={quality}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'historical' && analytics && quality && (
            <HistoricalAnalysisView
              kpis={analytics.kpis}
              monthly={analytics.monthly}
              weekdays={analytics.weekdays}
              categories={analytics.categories}
              products={analytics.productAnalytics}
              quality={quality}
            />
          )}

          {activeTab === 'forecast' && analytics && (
            <DemandForecastView
              forecast={analytics.forecast}
              products={analytics.productAnalytics}
            />
          )}

          {activeTab === 'inventory' && analytics && quality && (
            <InventoryOptimizationView
              stockItems={analytics.stockItems}
              products={analytics.productAnalytics}
              quality={quality}
            />
          )}

          {activeTab === 'alerts' && analytics && (
            <SmartAlertsView alerts={analytics.alerts} />
          )}

          {activeTab === 'report' && analytics && (
            <ExecutiveReportView
              report={analytics.executive}
              onExportPDF={handleExportPDF}
              onExportExcel={handleExportExcel}
              onExportCSV={handleExportCSV}
            />
          )}
        </main>
      </div>
    </div>
  );
}
