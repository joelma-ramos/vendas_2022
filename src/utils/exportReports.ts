import * as XLSX from 'xlsx';
import type {
  DashboardKPIs,
  DemandForecastSummary,
  ExecutiveReportData,
  MonthlyAggregate,
  ProductAnalytics,
  SmartAlert,
  StockOptimizationItem,
} from '../types/bi';
import { formatBRL, formatNumber } from './formatters';

export function exportFullReportExcel(params: {
  kpis: DashboardKPIs;
  monthly: MonthlyAggregate[];
  products: ProductAnalytics[];
  forecast: DemandForecastSummary;
  stockItems: StockOptimizationItem[];
  alerts: SmartAlert[];
  executive: ExecutiveReportData;
}): void {
  const { kpis, monthly, products, forecast, stockItems, alerts, executive } = params;
  const wb = XLSX.utils.book_new();

  // 1. Resumo Executivo
  const execRows: Record<string, string>[] = [
    { Secao: 'Metadados', Conteudo: `Fonte: ${executive.dataSourceLabel} | Período: ${executive.periodLabel} | Gerado em: ${executive.generatedAt}` },
    ...executive.salesDiagnosis.map((t) => ({ Secao: '1. Diagnóstico das Vendas', Conteudo: t })),
    ...executive.topAndBottomPerformance.map((t) => ({ Secao: '2. Maior e Menor Desempenho', Conteudo: t })),
    ...executive.keyTrends.map((t) => ({ Secao: '3. Principais Tendências', Conteudo: t })),
    ...executive.forecastSummary.map((t) => ({ Secao: '4. Previsão de Demanda (3 Meses)', Conteudo: t })),
    ...executive.inventoryIssues.map((t) => ({ Secao: '5. Gestão de Estoque', Conteudo: t })),
    ...executive.strategicRecommendations.map((t) => ({ Secao: '6. Recomendações Estratégicas', Conteudo: t })),
    ...executive.dataLimitationsAndImprovements.map((t) => ({ Secao: '7. Limitações e Melhorias', Conteudo: t })),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execRows), 'Resumo_Executivo');

  // 2. Indicadores Principais
  const kpiRows = [
    { Indicador: 'Faturamento Total', Valor: formatBRL(kpis.totalRevenue) },
    { Indicador: 'Quantidade Total Vendida', Valor: formatNumber(kpis.totalUnitsSold) },
    { Indicador: 'Produtos Comercializados', Valor: formatNumber(kpis.distinctProductsSold) },
    { Indicador: 'Ticket Médio', Valor: formatBRL(kpis.averageTicket) },
    { Indicador: 'Produto Mais Vendido', Valor: kpis.bestSellingProduct ? `${kpis.bestSellingProduct.productName} (${kpis.bestSellingProduct.quantity} un.)` : 'Indisponível' },
    { Indicador: 'Produto Menor Saída', Valor: kpis.worstSellingProduct ? `${kpis.worstSellingProduct.productName} (${kpis.worstSellingProduct.quantity} un.)` : 'Indisponível' },
    { Indicador: 'Média Mensal (Unidades)', Valor: formatNumber(kpis.monthlyAverageUnits, 1) },
    { Indicador: 'Média Mensal (Faturamento)', Valor: formatBRL(kpis.monthlyAverageRevenue) },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'KPIs_Principais');

  // 3. Série Mensal + Previsão
  const timelineRows = forecast.timeline.map((t) => ({
    Competencia: t.yearMonth,
    Tipo: t.isForecast ? 'Previsão (IA/ML)' : 'Realizado',
    Unidades_Reais: t.actualQty ?? '',
    Faturamento_Real_R$: t.actualRevenue !== null ? Number(t.actualRevenue.toFixed(2)) : '',
    Previsao_Ensemble_Un: t.ensembleQty ?? '',
    Previsao_Holt_Un: t.holtQty ?? '',
    Previsao_Regressao_Linear_Un: t.linearTrendQty ?? '',
    Previsao_Media_Movel_Un: t.movingAverageQty ?? '',
    Intervalo_Inferior_Un: t.forecastLowerQty ?? '',
    Intervalo_Superior_Un: t.forecastUpperQty ?? '',
    Faturamento_Previsto_R$: t.predictedRevenue !== null ? Number(t.predictedRevenue.toFixed(2)) : '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(timelineRows), 'Vendas_e_Previsao');

  // 4. Desempenho e Estoque por Produto
  const stockMap = new Map(stockItems.map((s) => [s.productId, s]));
  const prodRows = products.map((p) => {
    const s = stockMap.get(p.productId);
    return {
      ID_Produto: p.productId,
      Produto: p.productName,
      Categoria: p.category,
      Classe_ABC: p.abcClass,
      Participacao_Pct: Number(p.revenueSharePct.toFixed(2)),
      Qtd_Vendida_Periodo: p.totalQuantity,
      Faturamento_R$: p.totalRevenue !== null ? Number(p.totalRevenue.toFixed(2)) : 'Indisponível',
      Media_Mensal_Un: Number(p.monthlyAvgQuantity.toFixed(2)),
      Tendencia: p.trendDirection,
      Prev_Proximos_3M_Un: s?.predictedNext3MTotal ?? '',
      Estoque_Atual: p.currentStock ?? 'Não informado',
      Prazo_Reposicao_Dias: p.leadTimeDays ?? 'Não informado',
      Estoque_Seguranca: s?.safetyStock ?? 'Dados insuficientes',
      Ponto_Pedido: s?.reorderPoint ?? 'Dados insuficientes',
      Sugestao_Reposicao_Un: s?.suggestedReplenishmentQty ?? 0,
      Status_Estoque: s?.statusLabel ?? '',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'Produtos_ABC_Estoque');

  // 5. Alertas Inteligentes
  const alertRows = alerts.map((a) => ({
    Severidade: a.severity.toUpperCase(),
    Tipo_Alerta: a.typeLabel,
    ID_Produto: a.productId,
    Produto: a.productName,
    Categoria: a.category,
    Indicador: a.metricSummary,
    Descricao: a.description,
    Recomendacao: a.recommendation,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(alertRows.length ? alertRows : [{ Mensagem: 'Nenhum alerta crítico identificado' }]), 'Alertas_Inteligentes');

  // 6. Crescimento Mensal
  const monthRows = monthly.map((m) => ({
    Mes: m.yearMonth,
    Unidades: m.quantity,
    Faturamento_R$: m.revenue !== null ? Number(m.revenue.toFixed(2)) : 'Indisponível',
    Pedidos_Registros: m.ordersCount,
    Variacao_MoM_Qtd_Pct: m.momQtyGrowthPct !== null ? Number(m.momQtyGrowthPct.toFixed(2)) : '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthRows), 'Historico_Mensal');

  XLSX.writeFile(wb, `EComTech_Relatorio_BI_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportProductsCSV(products: ProductAnalytics[], stockItems: StockOptimizationItem[]): void {
  const stockMap = new Map(stockItems.map((s) => [s.productId, s]));
  const rows = products.map((p) => {
    const s = stockMap.get(p.productId);
    return {
      ID_Produto: p.productId,
      Produto: p.productName,
      Categoria: p.category,
      Classe_ABC: p.abcClass,
      Participacao_Pct: p.revenueSharePct.toFixed(2),
      Quantidade_Vendida: p.totalQuantity,
      Faturamento_BRL: p.totalRevenue !== null ? p.totalRevenue.toFixed(2) : '',
      Media_Mensal: p.monthlyAvgQuantity.toFixed(2),
      Tendencia: p.trendDirection,
      Previsao_3_Meses_Un: s?.predictedNext3MTotal ?? '',
      Estoque_Atual: p.currentStock ?? '',
      Prazo_Reposicao_Dias: p.leadTimeDays ?? '',
      Estoque_Seguranca: s?.safetyStock ?? '',
      Ponto_Pedido: s?.reorderPoint ?? '',
      Sugestao_Reposicao: s?.suggestedReplenishmentQty ?? 0,
      Status_Estoque: s?.statusLabel ?? '',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws, { FS: ';' });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `EComTech_Analise_Produtos_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
