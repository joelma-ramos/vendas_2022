import React from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import type { ExecutiveReportData } from '../types/bi';

interface ExecutiveReportViewProps {
  report: ExecutiveReportData;
  onExportExcel: () => void;
  onExportCSV: () => void;
}

export const ExecutiveReportView: React.FC<ExecutiveReportViewProps> = ({
  report,
  onExportExcel,
  onExportCSV,
}) => {
  const sections: { index: string; title: string; items: string[] }[] = [
    { index: '01.', title: 'Diagnóstico das Vendas', items: report.salesDiagnosis },
    { index: '02.', title: 'Produtos de Maior e Menor Desempenho', items: report.topAndBottomPerformance },
    { index: '03.', title: 'Principais Tendências Identificadas', items: report.keyTrends },
    { index: '04.', title: 'Resultado da Previsão de Demanda (3 Meses)', items: report.forecastSummary },
    { index: '05.', title: 'Problemas Identificados na Gestão de Estoque', items: report.inventoryIssues },
    { index: '06.', title: 'Recomendações Estratégicas para a Empresa', items: report.strategicRecommendations },
    { index: '07.', title: 'Limitações dos Dados e Sugestões de Melhorias', items: report.dataLimitationsAndImprovements },
  ];

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold text-sky-700">Relatório Gerencial e Acadêmico Automatizado</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              Resumo Executivo — E-ComTech Business Intelligence
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {report.dataSourceLabel} · Período: {report.periodLabel} · Emitido em {report.generatedAt}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 no-print shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={onExportCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
              Exportar Excel Completo
            </button>
          </div>
        </div>

        {/* Structured 7-Section Executive Document */}
        <div className="divide-y divide-slate-100">
          {sections.map((sec) => (
            <section key={sec.index} className="py-5">
              <h3 className="text-sm font-bold text-slate-900">
                <span className="font-mono text-sky-700 mr-2">{sec.index}</span>
                {sec.title}
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-700 leading-relaxed pl-6 list-disc">
                {sec.items.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
