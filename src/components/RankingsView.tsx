'use client';

import React, { useState } from 'react';
import { 
  Trophy, 
  Award, 
  Flame, 
  Crown, 
  Users, 
  Calendar, 
  Filter,
  Medal,
  Sparkles
} from 'lucide-react';

interface RankingsViewProps {
  rankingsData: any;
  accumulatedRankingsData: any;
  period: 'week' | 'total';
  setPeriod: (p: 'week' | 'total') => void;
  selectedWeek: { weekNumber: number; weekYear: number } | null;
  setSelectedWeek: (w: { weekNumber: number; weekYear: number } | null) => void;
}

export default function RankingsView({
  rankingsData,
  accumulatedRankingsData,
  period,
  setPeriod,
  selectedWeek,
  setSelectedWeek,
}: RankingsViewProps) {
  const [activeTab, setActiveTab] = useState<'nations' | 'tribes' | 'tribeLeaders' | 'nationLeaders'>('nations');

  const currentData = period === 'week' ? rankingsData : accumulatedRankingsData;

  const nationsList = currentData?.nations || [];
  const tribesList = currentData?.tribes || [];
  const tribeLeadersList = currentData?.tribeLeaders || [];
  const nationLeadersList = currentData?.nationLeaders || [];
  const availableWeeks = rankingsData?.availableWeeks || [];

  const maxPoints = Math.max(
    1,
    activeTab === 'nations'
      ? Math.max(...nationsList.map((i: any) => i.points), 1)
      : activeTab === 'tribes'
      ? Math.max(...tribesList.map((i: any) => i.points), 1)
      : activeTab === 'tribeLeaders'
      ? Math.max(...tribeLeadersList.map((i: any) => i.points), 1)
      : Math.max(...nationLeadersList.map((i: any) => i.points), 1)
  );
  const barPercent = (value: number) => Math.max(0, Math.min(100, Math.round((value / maxPoints) * 100)));

  return (
    <div className="space-y-6">
      
      {/* Barra de Filtro de Período e Semanas */}
      <div className="bg-dark-900 border border-dark-800 rounded-2xl p-3 sm:p-4 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        
        {/* Alternador de Período (Semanal vs Acumulado) */}
        <div className="flex items-center space-x-2 bg-dark-950 p-1 rounded-xl border border-dark-800 w-full sm:w-auto">
          <button
            onClick={() => setPeriod('week')}
            className={`min-h-11 flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all ${
              period === 'week'
                ? 'bg-amber-500 text-slate-100 shadow-md'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Visão Semanal</span>
          </button>
          <button
            onClick={() => setPeriod('total')}
            className={`min-h-11 flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all ${
              period === 'total'
                ? 'bg-amber-500 text-slate-100 shadow-md'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Total Acumulado do Rally</span>
          </button>
        </div>

        {/* Seletor de Semanas (quando em visão semanal) */}
        {period === 'week' && availableWeeks.length > 0 && (
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <span className="text-xs font-semibold text-slate-400 flex items-center space-x-1">
              <Filter className="w-3.5 h-3.5 text-amber-700" />
              <span>Semana:</span>
            </span>
            <select
              aria-label="Semana do ranking"
              value={selectedWeek ? `${selectedWeek.weekYear}-${selectedWeek.weekNumber}` : `${rankingsData?.targetWeek?.weekYear}-${rankingsData?.targetWeek?.weekNumber}`}
              onChange={(e) => {
                const [year, num] = e.target.value.split('-').map(Number);
                setSelectedWeek({ weekYear: year, weekNumber: num });
              }}
              className="min-h-11 flex-1 sm:flex-none bg-dark-950 border border-dark-700 text-slate-200 text-sm rounded-xl px-3 py-2 font-medium focus:outline-none focus:border-amber-500"
            >
              {availableWeeks.map((w: any) => (
                <option key={`${w.weekYear}-${w.weekNumber}`} value={`${w.weekYear}-${w.weekNumber}`}>
                  Semana {w.weekNumber} ({w.weekYear})
                </option>
              ))}
            </select>
          </div>
        )}

      </div>

      {/* Abas dos 4 Rankings - Mobile: Barra compacta de 4 colunas | Desktop: Grid 4 cards */}
      {/* Mobile Tab Bar */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-dark-950 rounded-xl border border-dark-800 md:hidden">
        {[
          { id: 'nations', label: 'Nações', icon: Trophy },
          { id: 'tribes', label: 'Tribos', icon: Flame },
          { id: 'tribeLeaders', label: 'Líd. Tribo', icon: Crown },
          { id: 'nationLeaders', label: 'Líd. Nação', icon: Award },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              aria-pressed={isActive}
              className={`py-2 px-1 rounded-lg flex flex-col items-center justify-center transition-all ${
                isActive
                  ? 'bg-amber-500 text-slate-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] font-bold tracking-tight truncate w-full text-center">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Desktop / Tablet Grid */}
      <div className="hidden md:grid md:grid-cols-4 gap-2">
        {[
          { id: 'nations', label: 'Nações (2)', icon: Trophy, count: nationsList.length },
          { id: 'tribes', label: 'Tribos (12)', icon: Flame, count: tribesList.length },
          { id: 'tribeLeaders', label: 'Líderes de Tribo', icon: Crown, count: tribeLeadersList.length },
          { id: 'nationLeaders', label: 'Líderes de Nação', icon: Award, count: nationLeadersList.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              aria-pressed={isActive}
              className={`min-h-14 p-3 sm:p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all ${
                isActive
                  ? 'bg-dark-900 border-amber-500 shadow-lg gold-glow text-amber-700'
                  : 'bg-dark-900/60 border-dark-800 text-slate-400 hover:border-dark-700 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isActive ? 'bg-amber-500/20 text-amber-700' : 'bg-dark-950 text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-100">{tab.label}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* LISTA DO RANKING SELECIONADO */}
      <div className="bg-dark-900 border border-dark-800 rounded-2xl p-3 sm:p-6 shadow-xl space-y-4">
        
        <div className="flex items-center justify-between pb-3 border-b border-dark-800">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex flex-wrap items-center gap-2">
              <span>Classificação Oficial</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-dark-950 border border-dark-700 text-slate-300">
                {period === 'week' ? `Semana ${rankingsData?.targetWeek?.weekNumber ?? ''} (${rankingsData?.targetWeek?.weekYear ?? ''})` : 'Geral Acumulado'}
              </span>
              {period === 'week' && typeof rankingsData?.targetWeek?.isPartial === 'boolean' && <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${rankingsData.targetWeek.isPartial ? 'bg-amber-950 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{rankingsData.targetWeek.isPartial ? 'Parcial' : 'Encerrada'}</span>}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Empates mantêm a mesma posição com transparência total.
            </p>
          </div>
        </div>

        {/* Renderização condicional dos itens */}
        <div className="space-y-3">
          
          {/* TAB 1: NAÇÕES */}
          {activeTab === 'nations' && (
            nationsList.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500">Nenhum dado encontrado.</p>
            ) : (
              nationsList.map((rankItem: any) => {
                const percent = barPercent(rankItem.points);
                const isFirst = rankItem.rank === 1;
                return (
                  <div
                    key={rankItem.item.id}
                    className={`p-2.5 sm:p-4 rounded-xl border flex items-center justify-between gap-2.5 sm:gap-4 transition-all ${
                      isFirst
                        ? 'bg-amber-950/20 border-amber-600/50'
                        : 'bg-dark-950/80 border-dark-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
                      <div
                        className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center shrink-0 shadow-md ${
                          isFirst ? 'bg-amber-500 text-slate-100' : 'bg-dark-800 text-slate-300'
                        }`}
                      >
                        {rankItem.rank}º
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5 sm:space-x-2">
                          <h4 className="text-xs sm:text-base font-black text-slate-100 truncate">{rankItem.item.name}</h4>
                          {rankItem.isTied && (
                            <span className="text-[9px] sm:text-[11px] px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full bg-amber-500/20 text-amber-800 border border-amber-500/30 font-bold shrink-0">
                              Empate
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-xs text-slate-400 block truncate">Nação Oficial do Rally</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 sm:space-x-4 shrink-0">
                      <div className="hidden sm:block w-36 md:w-64">
                        <div className="h-2 w-full bg-dark-900 rounded-full overflow-hidden border border-dark-800">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-sm sm:text-lg font-black text-amber-700 min-w-16 sm:w-20 text-right">
                        {rankItem.points} <span className="text-[10px] sm:text-xs text-slate-400">pts</span>
                      </span>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* TAB 2: TRIBOS */}
          {activeTab === 'tribes' && (
            tribesList.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500">Nenhuma tribo encontrada.</p>
            ) : (
              tribesList.map((rankItem: any) => {
                const percent = barPercent(rankItem.points);
                const isFirst = rankItem.rank === 1;
                return (
                  <div
                    key={rankItem.item.id}
                    className={`p-2.5 sm:p-3.5 rounded-xl border flex items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                      isFirst
                        ? 'bg-amber-950/20 border-amber-600/40'
                        : 'bg-dark-950/80 border-dark-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
                      <div
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl font-black text-xs flex items-center justify-center shrink-0 shadow-md ${
                          isFirst ? 'bg-amber-500 text-slate-100' : 'bg-dark-800 text-slate-300'
                        }`}
                      >
                        {rankItem.rank}º
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5 sm:space-x-2">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-100 truncate">{rankItem.item.name}</h4>
                          {rankItem.isTied && (
                            <span className="text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 border border-amber-500/30 font-bold shrink-0">
                              Empate
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-[11px] text-slate-400 block truncate">
                          {rankItem.item.nation?.name || 'Nação'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 sm:space-x-4 shrink-0">
                      <div className="hidden sm:block w-36 md:w-56">
                        <div className="h-2 w-full bg-dark-900 rounded-full overflow-hidden border border-dark-800">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-sm sm:text-base font-black text-amber-700 min-w-14 sm:w-16 text-right">
                        {rankItem.points} <span className="text-[10px] sm:text-xs text-slate-400">pts</span>
                      </span>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* TAB 3: LÍDERES DE TRIBO */}
          {activeTab === 'tribeLeaders' && (
            tribeLeadersList.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500">Nenhum líder de tribo pontuado.</p>
            ) : (
              tribeLeadersList.map((rankItem: any) => {
                const percent = barPercent(rankItem.points);
                const isFirst = rankItem.rank === 1;
                return (
                  <div
                    key={rankItem.item.id}
                    className={`p-2.5 sm:p-3.5 rounded-xl border flex items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                      isFirst
                        ? 'bg-amber-950/20 border-amber-600/40'
                        : 'bg-dark-950/80 border-dark-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
                      <div
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl font-black text-xs flex items-center justify-center shrink-0 shadow-md ${
                          isFirst ? 'bg-amber-500 text-slate-100' : 'bg-dark-800 text-slate-300'
                        }`}
                      >
                        {rankItem.rank}º
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5 sm:space-x-2">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-100 truncate">{rankItem.item.name}</h4>
                          {rankItem.isTied && (
                            <span className="text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 border border-amber-500/30 font-bold shrink-0">
                              Empate
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-[11px] text-slate-400 block truncate">
                          {rankItem.item.tribe?.name} ({rankItem.item.nation?.name})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 sm:space-x-4 shrink-0">
                      <div className="hidden sm:block w-36 md:w-56">
                        <div className="h-2 w-full bg-dark-900 rounded-full overflow-hidden border border-dark-800">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-sm sm:text-base font-black text-amber-700 min-w-14 sm:w-16 text-right">
                        {rankItem.points} <span className="text-[10px] sm:text-xs text-slate-400">pts</span>
                      </span>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* TAB 4: LÍDERES DE NAÇÃO */}
          {activeTab === 'nationLeaders' && (
            nationLeadersList.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500">Nenhum líder de nação pontuado.</p>
            ) : (
              nationLeadersList.map((rankItem: any) => {
                const percent = barPercent(rankItem.points);
                const isFirst = rankItem.rank === 1;
                return (
                  <div
                    key={rankItem.item.id}
                    className={`p-2.5 sm:p-3.5 rounded-xl border flex items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                      isFirst
                        ? 'bg-amber-950/20 border-amber-600/40'
                        : 'bg-dark-950/80 border-dark-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
                      <div
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl font-black text-xs flex items-center justify-center shrink-0 shadow-md ${
                          isFirst ? 'bg-amber-500 text-slate-100' : 'bg-dark-800 text-slate-300'
                        }`}
                      >
                        {rankItem.rank}º
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5 sm:space-x-2">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-100 truncate">{rankItem.item.name}</h4>
                          {rankItem.isTied && (
                            <span className="text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 border border-amber-500/30 font-bold shrink-0">
                              Empate
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-[11px] text-slate-400 block truncate">
                          {rankItem.item.nation?.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 sm:space-x-4 shrink-0">
                      <div className="hidden sm:block w-36 md:w-56">
                        <div className="h-2 w-full bg-dark-900 rounded-full overflow-hidden border border-dark-800">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-sm sm:text-base font-black text-amber-700 min-w-14 sm:w-16 text-right">
                        {rankItem.points} <span className="text-[10px] sm:text-xs text-slate-400">pts</span>
                      </span>
                    </div>
                  </div>
                );
              })
            )
          )}

        </div>

      </div>

    </div>
  );
}
