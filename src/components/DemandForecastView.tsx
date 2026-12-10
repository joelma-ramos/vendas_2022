import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Info, Search } from 'lucide-react';
import type {
  DemandForecastSummary,
  ForecastMethodId,
  ProductAnalytics,
  ProductForecast,
} from '../types/bi';
import { formatBRL, formatNumber, formatPercent } from '../utils/formatters';

interface DemandForecastViewProps {
  forecast: DemandForecastSummary;
  products: ProductAnalytics[];
}

export const DemandForecastView: React.FC<DemandForecastViewProps> = ({ forecast, products }) => {
  const [selectedModel, setSelectedModel] = useState<ForecastMethodId>(forecast.recommendedMethod);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSkuId, setSelectedSkuId] = useState<string>(
    forecast.productForecasts[0]?.productId ?? ''
  );

  // Build chart series including prediction band
  const chartData = useMemo(() => {
    return forecast.timeline.map((pt) => {
      const modelVal =
        selectedModel === 'ensemble'
          ? pt.ensembleQty
          : selectedModel === 'holt_damped'
            ? pt.holtQty
            : selectedModel === 'linear_trend'
              ? pt.linearTrendQty
              : pt.movingAverageQty;

      return {
        ...pt,
        selectedForecast: modelVal,
        bandRange:
          pt.isForecast && pt.forecastLowerQty !== null && pt.forecastUpperQty !== null
            ? [pt.forecastLowerQty, pt.forecastUpperQty]
            : undefined,
      };
    });
  }, [forecast.timeline, selectedModel]);

  const firstForecastLabel = useMemo(() => {
    const pt = forecast.timeline.find((t) => t.isForecast);
    return pt?.label ?? '';
  }, [forecast.timeline]);

  const filteredProductForecasts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return forecast.productForecasts.filter(
      (pf) =>
        !q ||
        pf.productName.toLowerCase().includes(q) ||
        pf.productId.toLowerCase().includes(q) ||
        pf.category.toLowerCase().includes(q)
    );
  }, [forecast.productForecasts, searchTerm]);

  const activeSkuForecast: ProductForecast | undefined = useMemo(
    () =>
      forecast.productForecasts.find((p) => p.productId === selectedSkuId) ??
      forecast.productForecasts[0],
    [forecast.productForecasts, selectedSkuId]
  );

  const activeSkuSeries = useMemo(() => {
    if (!activeSkuForecast) return [];
    const prod = products.find((p) => p.productId === activeSkuForecast.productId);
    if (!prod) return [];

    const hist = prod.monthlySeries.map((m) => ({
      label: m.yearMonth.slice(5) + '/' + m.yearMonth.slice(2, 4),
      actualQty: m.quantity as number | null,
      predictedQty: null as number | null,
      lowerQty: null as number | null,
      upperQty: null as number | null,
    }));

    const future = activeSkuForecast.next3Months.map((f) => ({
      label: f.label,
      actualQty: null as number | null,
      predictedQty: f.predictedQty,
      lowerQty: f.lowerQty,
      upperQty: f.upperQty,
    }));

    return [...hist, ...future];
  }, [activeSkuForecast, products]);

  const recModelObj = forecast.modelMetrics.find((m) => m.method === forecast.recommendedMethod);

  return (
    <div className="space-y-6">
      {/* Top Forecast KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Demanda Prevista (Próx. 3 Meses)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(forecast.totalPredicted3MUnits)}{' '}
            <span className="text-sm font-normal text-slate-500">un.</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Média projetada: {formatNumber(forecast.avgMonthlyPredictedUnits, 0)} un./mês
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Faturamento Estimado (3 Meses)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatBRL(forecast.totalPredicted3MRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Baseado no preço médio realizado histórico
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Variação vs. Últimos 3 Meses</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              forecast.expectedChangeVsLast3MAvgPct !== null && forecast.expectedChangeVsLast3MAvgPct > 0
                ? 'text-emerald-700'
                : forecast.expectedChangeVsLast3MAvgPct !== null && forecast.expectedChangeVsLast3MAvgPct < 0
                  ? 'text-red-700'
                  : 'text-slate-900'
            }`}
          >
            {formatPercent(forecast.expectedChangeVsLast3MAvgPct, true)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Comparação com média móvel recente</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Erro do Modelo Recomendado</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-900">
            {recModelObj && recModelObj.mae !== null
              ? `MAE ${formatNumber(recModelObj.mae, 1)} · RMSE ${formatNumber(recModelObj.rmse, 1)}`
              : 'Série curta'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 truncate" title={recModelObj?.label}>
            {recModelObj?.label ?? 'Média Móvel'}
          </p>
        </div>
      </div>

      {/* Seasonality & Methodological Caveat Banner */}
      <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 space-y-1">
          <p className="font-bold text-slate-900">
            Transparência Metodológica e Limitação de Sazonalidade (Base 2022)
          </p>
          <p>
            Como a base analisada contém apenas um ciclo anual (2022), <strong>não é estatisticamente comprovada sazonalidade anual recorrente</strong>.
            Por esse motivo, o motor preditivo combina Suavização Exponencial de Holt com tendência amortecida, Regressão Linear e Média Móvel de referência, evitando extrapolar picos pontuais (ex.: novembro) como crescimento contínuo no início do ano seguinte.
          </p>
        </div>
      </div>

      {/* Main Forecast Chart: Actual vs Predicted */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Demanda Histórica vs. Previsão dos Próximos 3 Meses
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare a série real de 2022 com o ajuste retrospectivo e a projeção futura (faixa sombreada indica intervalo de confiança).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                ['ensemble', 'Combinado (Ensemble)'],
                ['holt_damped', 'Holt Amortecido'],
                ['linear_trend', 'Regressão Linear'],
                ['moving_average', 'Média Móvel (Ref.)'],
              ] as [ForecastMethodId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedModel(id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  selectedModel === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} />
              <YAxis
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatNumber(v)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0b1f3a',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name?: string | number) => {
                  const key = String(name ?? '');
                  if (key === 'actualQty') return [`${formatNumber(Number(value))} un.`, 'Venda Real'];
                  if (key === 'selectedForecast')
                    return [`${formatNumber(Number(value))} un.`, 'Previsão / Ajuste'];
                  if (key === 'forecastUpperQty')
                    return [`${formatNumber(Number(value))} un.`, 'Limite Superior'];
                  if (key === 'forecastLowerQty')
                    return [`${formatNumber(Number(value))} un.`, 'Limite Inferior'];
                  return [String(value), key];
                }}
              />
              {firstForecastLabel && (
                <ReferenceLine
                  x={firstForecastLabel}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Horizonte Previsto →',
                    position: 'top',
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="forecastUpperQty"
                stroke="none"
                fill="#38bdf8"
                fillOpacity={0.18}
              />
              <Area
                type="monotone"
                dataKey="forecastLowerQty"
                stroke="none"
                fill="#ffffff"
                fillOpacity={0.85}
              />
              <Line
                type="monotone"
                dataKey="actualQty"
                name="actualQty"
                stroke="#0b1f3a"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#0b1f3a' }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="selectedForecast"
                name="selectedForecast"
                stroke="#0284c7"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 3.5, fill: '#38bdf8', stroke: '#0284c7', strokeWidth: 1.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <span className="flex items-center gap-2">
            <span className="w-5 h-0.5 bg-[#0b1f3a] inline-block" /> Vendas Reais (2022)
          </span>
          <span className="flex items-center gap-2">
            <span className="w-5 h-0.5 border-t-2 border-dashed border-[#0284c7] inline-block" /> Modelo Preditivo Selecionado
          </span>
          <span className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 bg-sky-400/25 border border-sky-300 rounded-xs inline-block" /> Intervalo de Confiança
          </span>
        </div>
      </div>

      {/* Model Error Comparison Table (MAE / RMSE / MAPE) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-bold text-slate-900">
          Avaliação Comparativa dos Modelos Preditivos (Validação Walk-Forward)
        </h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Indicadores de erro medidos fora da amostra (backtest temporal) para selecionar o modelo mais preciso.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 text-left font-semibold">Modelo</th>
                <th className="py-2.5 text-left font-semibold">Abordagem</th>
                <th className="py-2.5 text-right font-semibold">MAE (un.)</th>
                <th className="py-2.5 text-right font-semibold">RMSE (un.)</th>
                <th className="py-2.5 text-right font-semibold">MAPE (%)</th>
                <th className="py-2.5 text-right font-semibold">Seleção</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.modelMetrics.map((m) => {
                const isRec = m.method === forecast.recommendedMethod;
                return (
                  <tr key={m.method} className={isRec ? 'bg-sky-50/50' : 'hover:bg-slate-50'}>
                    <td className="py-3 pr-3 font-semibold text-slate-900">{m.label}</td>
                    <td className="py-3 pr-3 text-slate-600 max-w-md">{m.description}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-800">
                      {m.mae !== null ? formatNumber(m.mae, 2) : 'Indisponível'}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {m.rmse !== null ? formatNumber(m.rmse, 2) : 'Indisponível'}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-700">
                      {m.mape !== null ? formatPercent(m.mape) : 'Indisponível'}
                    </td>
                    <td className="py-3 text-right">
                      {isRec ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Recomendado
                        </span>
                      ) : (
                        <span className="text-slate-400">Referência</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual SKU Forecast Inspector + Full Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Selected SKU Detail Chart */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-sky-700">Previsão Individual por Produto</p>
            <h3 className="text-base font-bold text-slate-900 mt-1">
              {activeSkuForecast ? activeSkuForecast.productName : 'Selecione um Produto'}
            </h3>
            {activeSkuForecast && (
              <p className="text-xs text-slate-500 mt-1">
                {activeSkuForecast.productId} · {activeSkuForecast.category} ·{' '}
                {activeSkuForecast.activeMonths} mês(es) com vendas
              </p>
            )}

            {activeSkuForecast && (
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeSkuSeries} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b1f3a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                      formatter={(v: unknown, name?: string | number) => [
                        `${formatNumber(Number(v))} un.`,
                        String(name ?? '') === 'actualQty' ? 'Realizado' : 'Previsto',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualQty"
                      stroke="#0b1f3a"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predictedQty"
                      stroke="#0284c7"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={{ r: 3.5, fill: '#38bdf8' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {activeSkuForecast && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                {activeSkuForecast.next3Months.map((m) => (
                  <div key={m.yearMonth} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <p className="text-[11px] text-slate-500">{m.label}</p>
                    <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatNumber(m.predictedQty)} un.
                    </p>
                    <p className="text-[10px] font-mono text-slate-500">
                      [{m.lowerQty}–{m.upperQty}]
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 flex items-start gap-1.5 pt-1">
                <AlertCircle className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                <span>{activeSkuForecast.note}</span>
              </p>
            </div>
          )}
        </div>

        {/* All SKUs Forecast Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Previsão Individual (Próximos 3 Meses)</h3>
              <p className="text-xs text-slate-500">Clique em um produto para visualizar a curva individual</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar produto..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-semibold">Produto</th>
                  <th className="py-2 text-right font-semibold">Média Hist.</th>
                  <th className="py-2 text-right font-semibold">Prev. 3M</th>
                  <th className="py-2 text-right font-semibold">Var.</th>
                  <th className="py-2 text-right font-semibold">MAE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProductForecasts.map((pf) => {
                  const selected = pf.productId === activeSkuForecast?.productId;
                  return (
                    <tr
                      key={pf.productId}
                      onClick={() => setSelectedSkuId(pf.productId)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-sky-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900 truncate max-w-[200px]">{pf.productName}</p>
                        <p className="text-[11px] text-slate-500">
                          {pf.productId} · {pf.sufficientHistory ? 'Histórico suficiente' : 'Histórico curto'}
                        </p>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatNumber(pf.historicalAvgMonthlyQty, 1)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatNumber(pf.totalNext3MonthsQty)} un.
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        <span
                          className={
                            pf.changeVsRecentAvgPct !== null && pf.changeVsRecentAvgPct > 5
                              ? 'text-emerald-700'
                              : pf.changeVsRecentAvgPct !== null && pf.changeVsRecentAvgPct < -5
                                ? 'text-red-700'
                                : 'text-slate-600'
                          }
                        >
                          {formatPercent(pf.changeVsRecentAvgPct, true)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {pf.mae !== null ? formatNumber(pf.mae, 1) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Limitations List */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Limitações da Previsão e Notas Técnicas do Modelo
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600">
          <ul className="space-y-2 list-disc pl-4">
            {forecast.methodologicalNotes.map((n, idx) => (
              <li key={idx}>{n}</li>
            ))}
          </ul>
          <ul className="space-y-2 list-disc pl-4">
            {forecast.limitations.map((l, idx) => (
              <li key={idx}>{l}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
