import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type {
  DashboardKPIs,
  DataQualityReport,
  MonthlyAggregate,
  ProductAnalytics,
} from '../types/bi';
import { formatBRL, formatNumber, formatPercent } from '../utils/formatters';

interface MainDashboardViewProps {
  kpis: DashboardKPIs;
  monthly: MonthlyAggregate[];
  products: ProductAnalytics[];
  quality: DataQualityReport;
  onNavigate: (tab: 'historical' | 'forecast' | 'inventory' | 'alerts') => void;
}

export const MainDashboardView: React.FC<MainDashboardViewProps> = ({
  kpis,
  monthly,
  products,
  quality,
  onNavigate,
}) => {
  const soldProducts = products.filter((p) => p.totalQuantity > 0);
  const top5 = [...soldProducts].sort((a, b) => b.totalQuantity - a.totalQuantity).slice(0, 5);
  const bottom5 = [...soldProducts].sort((a, b) => a.totalQuantity - b.totalQuantity).slice(0, 5);

  const growthColor =
    kpis.salesGrowthPct === null
      ? 'text-slate-600'
      : kpis.salesGrowthPct > 0
        ? 'text-emerald-700'
        : kpis.salesGrowthPct < 0
          ? 'text-red-700'
          : 'text-slate-700';

  return (
    <div className="space-y-6">
      {/* 8 Mandatory KPIs in crisp 4x2 grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Faturamento Total */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Faturamento Total</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatBRL(kpis.totalRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {quality.revenueAvailable
              ? quality.revenueEstimatedCount > 0
                ? `${formatNumber(quality.revenueEstimatedCount)} reg. via preço de catálogo`
                : 'Baseado nos valores informados'
              : 'Coluna de preço/valor não informada'}
          </p>
        </div>

        {/* 2. Quantidade Total Vendida */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Quantidade Total Vendida</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(kpis.totalUnitsSold)} <span className="text-sm font-normal text-slate-500">un.</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Em {formatNumber(monthly.length)} mês(es) analisado(s)
          </p>
        </div>

        {/* 3. Número de Produtos Comercializados */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Produtos Comercializados</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(kpis.distinctProductsSold)}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {formatNumber(kpis.catalogTotalProducts)}
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            SKUs ativos frente ao catálogo cadastrado
          </p>
        </div>

        {/* 4. Ticket Médio por Venda */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ticket Médio por Venda</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatBRL(kpis.averageTicket)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {kpis.averageTicketBasis === 'order_id'
              ? 'Calculado por pedido único (ID)'
              : kpis.averageTicketBasis === 'transaction_row'
                ? 'Calculado por registro de venda'
                : 'Requer coluna de valor/preço'}
          </p>
        </div>

        {/* 5. Produto Mais Vendido */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Produto Mais Vendido</p>
          <p
            className="mt-2 text-base font-bold text-slate-900 truncate"
            title={kpis.bestSellingProduct?.productName ?? ''}
          >
            {kpis.bestSellingProduct ? kpis.bestSellingProduct.productName : 'Indisponível'}
          </p>
          <p className="mt-1.5 text-xs font-mono tabular-nums text-sky-700 font-medium">
            {kpis.bestSellingProduct
              ? `${formatNumber(kpis.bestSellingProduct.quantity)} un. · ${kpis.bestSellingProduct.productId}`
              : 'Sem registros'}
          </p>
        </div>

        {/* 6. Produto com Menor Saída */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Produto com Menor Saída</p>
          <p
            className="mt-2 text-base font-bold text-slate-900 truncate"
            title={kpis.worstSellingProduct?.productName ?? ''}
          >
            {kpis.worstSellingProduct ? kpis.worstSellingProduct.productName : 'Indisponível'}
          </p>
          <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
            {kpis.worstSellingProduct
              ? `${formatNumber(kpis.worstSellingProduct.quantity)} un. · ${kpis.worstSellingProduct.productId}`
              : 'Sem registros'}
          </p>
        </div>

        {/* 7. Crescimento ou Queda das Vendas */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Crescimento / Queda das Vendas</p>
          <div className={`mt-2 flex items-center gap-1.5 text-2xl font-bold font-mono tabular-nums ${growthColor}`}>
            {kpis.salesGrowthPct !== null && kpis.salesGrowthPct > 0 && <ArrowUpRight className="w-5 h-5" />}
            {kpis.salesGrowthPct !== null && kpis.salesGrowthPct < 0 && <ArrowDownRight className="w-5 h-5" />}
            {kpis.salesGrowthPct === 0 && <Minus className="w-5 h-5" />}
            <span>{formatPercent(kpis.salesGrowthPct, true)}</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 truncate">{kpis.salesGrowthLabel}</p>
        </div>

        {/* 8. Média Mensal de Vendas */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Média Mensal de Vendas</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(kpis.monthlyAverageUnits, 1)}{' '}
            <span className="text-sm font-normal text-slate-500">un./mês</span>
          </p>
          <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-500">
            {kpis.monthlyAverageRevenue !== null
              ? `${formatBRL(kpis.monthlyAverageRevenue)} / mês`
              : 'Receita média indisponível'}
          </p>
        </div>
      </div>

      {/* Main Evolution Chart + Quick Context */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Evolução Mensal do Volume e Faturamento
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {kpis.peakMonth && kpis.troughMonth
                ? `Pico em ${kpis.peakMonth.label} (${formatNumber(kpis.peakMonth.quantity)} un.) · Menor movimento em ${kpis.troughMonth.label} (${formatNumber(kpis.troughMonth.quantity)} un.)`
                : 'Série temporal consolidada do período selecionado'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('historical')}
              className="text-sky-700 hover:text-sky-900 font-semibold cursor-pointer whitespace-nowrap"
            >
              Ver Análise Histórica →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="text-slate-700 hover:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
            >
              Previsão 3 Meses →
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ecomBlueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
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
                  if (key === 'quantity') return [`${formatNumber(Number(value))} un.`, 'Quantidade'];
                  if (key === 'revenue') return [formatBRL(Number(value)), 'Faturamento'];
                  return [String(value), key];
                }}
              />
              <Area
                type="monotone"
                dataKey="quantity"
                name="quantity"
                stroke="#0284c7"
                strokeWidth={2.5}
                fill="url(#ecomBlueGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top 5 vs Bottom 5 Table Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Top 5 Produtos Mais Vendidos</h3>
            <span className="text-xs text-slate-500">Por volume físico</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-semibold">Produto</th>
                  <th className="py-2 text-right font-semibold">Qtd.</th>
                  <th className="py-2 text-right font-semibold">Faturamento</th>
                  <th className="py-2 text-right font-semibold">ABC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {top5.map((p) => (
                  <tr key={p.productId} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900 truncate max-w-[220px]">{p.productName}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.productId} · {p.category}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(p.totalQuantity)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatBRL(p.totalRevenue)}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-sky-700">
                      {p.abcClass}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">5 Produtos com Menor Saída</h3>
            <span className="text-xs text-slate-500">Entre itens vendidos no período</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-semibold">Produto</th>
                  <th className="py-2 text-right font-semibold">Qtd.</th>
                  <th className="py-2 text-right font-semibold">Média/Mês</th>
                  <th className="py-2 text-right font-semibold">ABC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bottom5.map((p) => (
                  <tr key={p.productId} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900 truncate max-w-[220px]">{p.productName}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.productId} · {p.category}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(p.totalQuantity)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {formatNumber(p.monthlyAvgQuantity, 1)}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-slate-600">
                      {p.abcClass}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
