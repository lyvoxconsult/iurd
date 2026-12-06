'use client';

import React, { useState, useEffect, useRef } from 'react';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { X, Award, Flame, Crown, MinusCircle, CheckCircle2, AlertCircle, Info } from 'lucide-react';

interface ScoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  challenges: any[];
  nations: any[];
  tribes: any[];
  people: any[];
  userRole?: 'ADMIN' | 'LEADER' | null;
  initialChallengeTitle?: string;
  initialChallengeId?: string;
  initialLeaderId?: string;
}

export default function ScoreModal({
  isOpen,
  onClose,
  onSuccess,
  challenges,
  nations,
  tribes,
  people,
  userRole,
  initialChallengeTitle = '',
  initialChallengeId = '',
  initialLeaderId = '',
}: ScoreModalProps) {
  const [modalTab, setModalTab] = useState<'challenge' | 'leader' | 'penalty'>('challenge');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Challenge Form State
  const [challengeTitle, setChallengeTitle] = useState('');
  const [targetType, setTargetType] = useState<'nation' | 'tribe' | 'person'>('nation');
  const [targetId, setTargetId] = useState('');
  const [selectedTribeIds, setSelectedTribeIds] = useState<string[]>([]);
  const pendingChallengeRequest = useRef<{ payload: string; key: string } | null>(null);
  const [points, setPoints] = useState<number | ''>(10);
  const [scoreDate, setScoreDate] = useState('');
  const [notes, setNotes] = useState('');

  // Leader Form State
  const [selectedLeaderId, setSelectedLeaderId] = useState('');
  const [leaderPoints, setLeaderPoints] = useState<number | ''>(50);
  const [leaderReason, setLeaderReason] = useState('');
  const [leaderScoreDate, setLeaderScoreDate] = useState('');

  // Penalidade independente dos desafios e do ranking de líderes
  const [penaltyTargetType, setPenaltyTargetType] = useState<'nation' | 'tribe'>('nation');
  const [penaltyTargetId, setPenaltyTargetId] = useState('');
  const [penaltyPoints, setPenaltyPoints] = useState<number | ''>('');
  const [penaltyReason, setPenaltyReason] = useState('');
  const [penaltyScoreDate, setPenaltyScoreDate] = useState('');
  const pendingPenaltyRequest = useRef<{ payload: string; key: string } | null>(null);

  // Set default dates on open
  useEffect(() => {
    if (isOpen) {
      const localIso = formatInTimeZone(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm");
      setScoreDate(localIso);
      setLeaderScoreDate(localIso);
      setPenaltyScoreDate(localIso);
      setErrorMsg(null);
      setSuccessMsg(null);
      setChallengeTitle(initialChallengeTitle || '');
      setPoints(challenges.find((challenge) => challenge.id === initialChallengeId)?.defaultPoints ?? 10);

      if (initialLeaderId) {
        setSelectedLeaderId(initialLeaderId);
        setModalTab('leader');
      } else {
        setModalTab('challenge');
      }

      if (nations.length > 0 && !targetId) {
        setTargetId(nations[0].id);
      }
    }
  }, [isOpen, initialChallengeTitle, initialChallengeId, initialLeaderId, nations, challenges]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() => dialogRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
        .filter((item) => item.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen]);

  const selectedChallenge = initialChallengeId
    ? challenges.find((challenge) => challenge.id === initialChallengeId)
    : undefined;

  // Switch target type and default target ID
  const handleTargetTypeChange = (type: 'nation' | 'tribe' | 'person') => {
    setTargetType(type);
    if (type === 'nation' && nations.length > 0) {
      setTargetId(nations[0].id);
    } else if (type === 'tribe' && tribes.length > 0) {
      setTargetId('');
    } else if (type === 'person' && activePeople.length > 0) {
      setTargetId(activePeople[0].id);
    } else {
      setTargetId('');
    }
  };

  const activePeople = people.filter((p) => p.active !== false);
  const selectedTribes = tribes.filter((tribe) => selectedTribeIds.includes(tribe.id));
  const pointsPerTribe = Number(selectedChallenge?.defaultPoints ?? points) || 0;
  const tribeTotalsByNation = selectedTribes.reduce<Record<string, { name: string; points: number }>>((totals, tribe) => {
    const nationId = tribe.nationId;
    const name = tribe.nation?.name || nations.find((nation) => nation.id === nationId)?.name || 'Nação';
    const current = totals[nationId] || { name, points: 0 };
    totals[nationId] = { name, points: current.points + pointsPerTribe };
    return totals;
  }, {});
  const leadersOnly = activePeople.filter(
    (p) => p.role === 'lider_tribo' || p.role === 'lider_nacao'
  );

  const handleSubmitChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!challengeTitle.trim() || challengeTitle.trim().length < 2) {
      setErrorMsg('Escreva qual foi o desafio');
      return;
    }
    if (targetType === 'tribe' ? selectedTribeIds.length === 0 : !targetId) {
      setErrorMsg('Selecione o alvo da pontuação');
      return;
    }
    if (!points || Number(points) <= 0) {
      setErrorMsg('Informe uma quantidade de pontos positiva');
      return;
    }

    setLoading(true);
    try {
      const requestPayload = {
        ...(selectedChallenge ? { challengeId: selectedChallenge.id } : { challengeTitle: challengeTitle.trim() }),
        targetType,
        ...(targetType === 'tribe' ? { targetIds: [...selectedTribeIds].sort() } : { targetId }),
        points: selectedChallenge ? selectedChallenge.defaultPoints : Number(points),
        scoreDate: scoreDate ? fromZonedTime(scoreDate, 'America/Sao_Paulo').toISOString() : new Date().toISOString(),
        notes: notes || undefined,
      };
      const payload = JSON.stringify(requestPayload);
      if (pendingChallengeRequest.current?.payload !== payload) {
        pendingChallengeRequest.current = { payload, key: `ch-${crypto.randomUUID()}` };
      }
      const res = await fetch('/api/scores/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...requestPayload, idempotencyKey: pendingChallengeRequest.current.key }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao lançar pontuação de desafio');
      }

      setSuccessMsg(targetType === 'tribe'
        ? `Pontuação lançada para ${selectedTribeIds.length} ${selectedTribeIds.length === 1 ? 'tribo' : 'tribos'}!`
        : 'Pontuação lançada com sucesso no placar!');
      pendingChallengeRequest.current = null;
      setChallengeTitle('');
      setSelectedTribeIds([]);
      setNotes('');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro inesperado');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedLeaderId) {
      setErrorMsg('Selecione um líder');
      return;
    }
    if (!leaderPoints || Number(leaderPoints) <= 0) {
      setErrorMsg('Informe uma quantidade de pontos positiva');
      return;
    }
    if (!leaderReason || leaderReason.trim().length < 3) {
      setErrorMsg('O motivo do lançamento é obrigatório (mínimo 3 caracteres)');
      return;
    }

    setLoading(true);
    try {
      const idempotencyKey = `ld-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const res = await fetch('/api/scores/leader', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leaderId: selectedLeaderId,
          points: Number(leaderPoints),
          reason: leaderReason.trim(),
          scoreDate: leaderScoreDate ? fromZonedTime(leaderScoreDate, 'America/Sao_Paulo').toISOString() : new Date().toISOString(),
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao lançar pontos de líder');
      }

      setSuccessMsg('Pontuação manual de líder registrada no ranking individual!');
      setLeaderReason('');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro inesperado');
    } finally {
      setLoading(false);
    }
  };

  const penaltyTarget = penaltyTargetType === 'nation'
    ? nations.find((nation) => nation.id === penaltyTargetId)
    : tribes.find((tribe) => tribe.id === penaltyTargetId);
  const penaltyNation = penaltyTargetType === 'nation'
    ? penaltyTarget
    : nations.find((nation) => nation.id === penaltyTarget?.nationId);

  const handleSubmitPenalty = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const amount = Number(penaltyPoints);
    if (!penaltyTargetId || !penaltyTarget) {
      setErrorMsg('Selecione a nação ou tribo que receberá o desconto.');
      return;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setErrorMsg('Informe uma quantidade inteira e positiva de pontos.');
      return;
    }
    if (penaltyReason.trim().length < 3 || !penaltyScoreDate) {
      setErrorMsg('Informe o motivo e a data da penalidade.');
      return;
    }
    const impact = penaltyTargetType === 'tribe'
      ? `${penaltyTarget.name} e ${penaltyNation?.name || 'sua nação'}`
      : penaltyTarget.name;
    if (!window.confirm(`Descontar ${amount} pontos de ${impact}? Esta penalidade ficará registrada no histórico.`)) return;

    setLoading(true);
    try {
      const requestPayload = {
        targetType: penaltyTargetType,
        targetId: penaltyTargetId,
        points: amount,
        reason: penaltyReason.trim(),
        scoreDate: fromZonedTime(penaltyScoreDate, 'America/Sao_Paulo').toISOString(),
      };
      const payload = JSON.stringify(requestPayload);
      if (pendingPenaltyRequest.current?.payload !== payload) {
        pendingPenaltyRequest.current = { payload, key: `pn-${crypto.randomUUID()}` };
      }
      const response = await fetch('/api/scores/penalty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...requestPayload, idempotencyKey: pendingPenaltyRequest.current.key }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao registrar penalidade.');
      pendingPenaltyRequest.current = null;
      setSuccessMsg(`Desconto de ${amount} pontos registrado para ${impact}.`);
      setPenaltyPoints('');
      setPenaltyReason('');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1000);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao registrar penalidade.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="score-dialog-title"
        tabIndex={-1}
        className="relative w-full max-h-[92dvh] sm:max-h-[85vh] sm:max-w-lg overflow-y-auto bg-dark-900 border border-dark-700/80 rounded-t-[28px] sm:rounded-2xl shadow-2xl p-4 pb-6 sm:p-6 focus:outline-none flex flex-col"
      >
        {/* Barra de puxar no mobile (Bottom Sheet handle) */}
        <div className="sm:hidden w-12 h-1 bg-dark-600 rounded-full mx-auto mb-2.5 shrink-0" />
        
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-dark-800">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center border border-amber-500/30 shrink-0">
              {modalTab === 'challenge' ? <Flame className="w-4 h-4 sm:w-5 sm:h-5" /> : modalTab === 'leader' ? <Crown className="w-4 h-4 sm:w-5 sm:h-5" /> : <MinusCircle className="w-4 h-4 sm:w-5 sm:h-5" />}
            </div>
            <div>
              <h2 id="score-dialog-title" className="text-base sm:text-lg font-bold text-slate-100">{modalTab === 'penalty' ? 'Descontar Pontos' : 'Lançar Pontuação'}</h2>
              <p className="text-[11px] sm:text-xs text-slate-400">IURD Umarizal • Registro de pontos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar lançamento"
            className="min-h-11 min-w-11 flex items-center justify-center text-slate-400 hover:text-slate-100 rounded-lg hover:bg-dark-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas do Modal */}
        {userRole === 'LEADER' && (
          <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 text-xs flex items-center space-x-2">
            <Info className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Modo Consulta: Lançamento de pontos exclusivo para administradores (ADM).</span>
          </div>
        )}

        <div className={`grid ${userRole === 'LEADER' ? 'grid-cols-2' : 'grid-cols-3'} gap-1 sm:gap-2 mt-3 sm:mt-4 p-1 bg-dark-950 rounded-xl border border-dark-800`}>
          <button
            type="button"
            onClick={() => {
              setModalTab('challenge');
              setErrorMsg(null);
            }}
            className={`min-h-10 sm:min-h-11 py-1.5 sm:py-2 px-1 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold flex items-center justify-center gap-1 transition-all ${
              modalTab === 'challenge'
                ? 'bg-amber-500 text-slate-100 shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="hidden sm:block w-4 h-4" />
            <span className="sm:hidden">Desafio</span><span className="hidden sm:inline">Desafio do Rally</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModalTab('leader');
              setErrorMsg(null);
            }}
            className={`min-h-10 sm:min-h-11 py-1.5 sm:py-2 px-1 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold flex items-center justify-center gap-1 transition-all ${
              modalTab === 'leader'
                ? 'bg-amber-500 text-slate-100 shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crown className="hidden sm:block w-4 h-4" />
            <span className="sm:hidden">Líder</span><span className="hidden sm:inline">Pontos de Líder</span>
          </button>
          {userRole !== 'LEADER' && (
            <button
              type="button"
              onClick={() => { setModalTab('penalty'); setErrorMsg(null); }}
              className={`min-h-10 sm:min-h-11 py-1.5 sm:py-2 px-1 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold flex items-center justify-center gap-1 transition-all ${
                modalTab === 'penalty' ? 'bg-red-700 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MinusCircle className="hidden sm:block w-4 h-4" />
              <span>Descontar</span>
            </button>
          )}
        </div>

        {/* Alertas */}
        {errorMsg && (
          <div className="mt-3 p-2.5 sm:p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-red-800 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mt-3 p-2.5 sm:p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-800 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Formulário 1: Desafio */}
        {modalTab === 'challenge' && (
          <form onSubmit={handleSubmitChallenge} className="mt-3 sm:mt-4 space-y-3 sm:space-y-3.5 flex-1 flex flex-col justify-between">
            <div className="space-y-3">
              {/* Escrever o Desafio Dinamicamente */}
              <div>
                <label htmlFor="challenge-title" className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1">
                  Qual foi o desafio? <span className="text-amber-700">*</span>
                </label>
                <input
                  id="challenge-title"
                  type="text"
                  placeholder="Escreva qual foi o desafio realizado..."
                  value={challengeTitle}
                  onChange={(e) => setChallengeTitle(e.target.value)}
                  readOnly={!!selectedChallenge}
                  className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  required
                  autoFocus
                />
              </div>

              {/* Tipo de Alvo: Nação / Tribo / Pessoa */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Alvo da Pontuação <span className="text-amber-700">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'nation', label: 'Nação' },
                    { id: 'tribe', label: 'Tribo' },
                    { id: 'person', label: 'Pessoa' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={targetType === t.id}
                      onClick={() => handleTargetTypeChange(t.id as any)}
                      className={`min-h-10 py-1.5 sm:py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                        targetType === t.id
                          ? 'bg-amber-500/20 border-amber-500 text-amber-800'
                          : 'bg-dark-950 border-dark-800 text-slate-400 hover:border-dark-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selecionar Alvo Específico */}
              <div>
                <label htmlFor={targetType === 'tribe' ? undefined : 'score-target'} className="block text-xs font-semibold text-slate-300 mb-1">
                  {targetType === 'nation'
                    ? 'Selecione a Nação'
                    : targetType === 'tribe'
                    ? 'Selecione uma ou mais Tribos'
                    : 'Selecione o Integrante'}{' '}
                  <span className="text-amber-700">*</span>
                </label>

                {targetType === 'nation' && (
                  <select
                    id="score-target"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                    required
                  >
                    {nations.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                )}

                {targetType === 'tribe' && (
                  <div className="rounded-xl border border-dark-700 bg-dark-950 p-2">
                    <div className="flex justify-between gap-2 px-1 pb-1 text-xs">
                      <span className="text-slate-400">{selectedTribeIds.length} selecionadas</span>
                      <div className="flex gap-3">
                        <button type="button" className="text-sky-700 font-semibold" onClick={() => setSelectedTribeIds(tribes.map((tribe) => tribe.id))}>Todas</button>
                        <button type="button" className="text-slate-400 font-semibold" onClick={() => setSelectedTribeIds([])}>Limpar</button>
                      </div>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {tribes.map((tribe) => (
                        <label key={tribe.id} className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-xs text-slate-200 hover:bg-dark-800">
                          <input
                            type="checkbox"
                            checked={selectedTribeIds.includes(tribe.id)}
                            onChange={(event) => setSelectedTribeIds((current) => event.target.checked
                              ? [...current, tribe.id]
                              : current.filter((id) => id !== tribe.id))}
                            className="h-4 w-4 accent-amber-500"
                          />
                          <span className="min-w-0 truncate">{tribe.name}</span>
                          <span className="ml-auto shrink-0 text-slate-400">{tribe.nation?.name || 'Nação'}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {targetType === 'person' && (
                  <select
                    id="score-target"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                    required
                  >
                    {activePeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.tribe?.name} ({p.nation?.name})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Regra Explicativa Visual */}
              <div className="p-2.5 sm:p-3 bg-dark-950 border border-dark-800 rounded-xl text-xs text-slate-400 flex items-start space-x-2">
                <Info className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
                <div>
                  {targetType === 'nation' && (
                    <span>
                      <strong>Alvo Nação:</strong> Pontua <u>somente a nação</u> selecionada.
                    </span>
                  )}
                  {targetType === 'tribe' && (
                    <div>
                      <strong>{selectedTribeIds.length} {selectedTribeIds.length === 1 ? 'tribo' : 'tribos'} × {pointsPerTribe} pontos</strong>
                      <span className="block">Cada tribo recebe o valor integral; os pontos somam à sua nação.</span>
                      {Object.values(tribeTotalsByNation).map((total) => (
                        <span key={total.name} className="block">{total.name}: +{total.points} pontos</span>
                      ))}
                    </div>
                  )}
                  {targetType === 'person' && (
                    <span>
                      <strong>Alvo Pessoa:</strong> Pontua a tribo e a nação desta pessoa. Se a pessoa for líder, não altera o ranking de líderes.
                    </span>
                  )}
                </div>
              </div>

              {/* Pontos e Data - Em 2 colunas mesmo no mobile para economizar altura */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label htmlFor="challenge-points" className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1">
                    Pontos <span className="text-amber-700">*</span>
                  </label>
                  <input
                    id="challenge-points"
                    type="number"
                    min="1"
                    value={selectedChallenge?.defaultPoints ?? points}
                    onChange={(e) => setPoints(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    disabled={!!selectedChallenge}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500 disabled:opacity-70 font-semibold"
                    required
                  />
                  {selectedChallenge && <p className="mt-1 text-[10px] text-slate-400">Valor fixo do desafio.</p>}
                </div>

                <div>
                  <label htmlFor="challenge-date" className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1">
                    Data e Hora <span className="text-amber-700">*</span>
                  </label>
                  <input
                    id="challenge-date"
                    type="datetime-local"
                    value={scoreDate}
                    onChange={(e) => setScoreDate(e.target.value)}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-2.5 sm:px-3 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              {/* Observações */}
              <div>
                <label htmlFor="challenge-notes" className="block text-xs font-semibold text-slate-300 mb-1">
                  Observações (opcional)
                </label>
                <input
                  id="challenge-notes"
                  type="text"
                  placeholder="Ex: Culto com mobilização máxima"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-10 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Ação Sticky na parte inferior */}
            <div className="sticky bottom-0 bg-dark-900/95 backdrop-blur-sm pt-3 pb-1 -mx-1 px-1 border-t border-dark-800/60 mt-3">
              <button
                type="submit"
                disabled={loading || userRole === 'LEADER'}
                className="w-full min-h-12 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-100 font-bold text-sm shadow-lg shadow-amber-500/20 disabled:opacity-50 transition-all active:scale-[0.98]"
              >
                {userRole === 'LEADER' ? 'Lançamento exclusivo para ADM' : loading ? 'Registrando...' : 'Confirmar Lançamento de Desafio'}
              </button>
            </div>
          </form>
        )}

        {/* Formulário 2: Pontos de Líder */}
        {modalTab === 'leader' && (
          <form onSubmit={handleSubmitLeader} className="mt-3 sm:mt-4 space-y-3 sm:space-y-3.5 flex-1 flex flex-col justify-between">
            <div className="space-y-3">
              {/* Escolher Líder */}
              <div>
                <label htmlFor="leader-target" className="block text-xs font-semibold text-slate-300 mb-1">
                  Selecione o Líder <span className="text-amber-700">*</span>
                </label>
                <select
                  id="leader-target"
                  value={selectedLeaderId}
                  onChange={(e) => setSelectedLeaderId(e.target.value)}
                  className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                  required
                >
                  <option value="">-- Selecione um líder --</option>
                  {leadersOnly.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} — {l.role === 'lider_nacao' ? 'Líder de Nação' : 'Líder de Tribo'} ({l.nation?.name})
                    </option>
                  ))}
                </select>
              </div>

              {/* Regra Explicativa de Líder */}
              <div className="p-2.5 sm:p-3 bg-amber-950/30 border border-amber-800/40 rounded-xl text-xs text-amber-800/90 flex items-start space-x-2">
                <Crown className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
                <div>
                  <strong>Regra Exclusiva de Líderes:</strong> Esta pontuação entra{' '}
                  <u>somente no ranking do líder</u>. Não altera em nenhuma hipótese o placar da tribo ou da nação.
                </div>
              </div>

              {/* Pontos e Data - Em 2 colunas no mobile */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label htmlFor="leader-points" className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1">
                    Pontos <span className="text-amber-700">*</span>
                  </label>
                  <input
                    id="leader-points"
                    type="number"
                    min="1"
                    value={leaderPoints}
                    onChange={(e) => setLeaderPoints(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500 font-semibold"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="leader-date" className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1">
                    Data e Hora <span className="text-amber-700">*</span>
                  </label>
                  <input
                    id="leader-date"
                    type="datetime-local"
                    value={leaderScoreDate}
                    onChange={(e) => setLeaderScoreDate(e.target.value)}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-2.5 sm:px-3 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              {/* Motivo OBRIGATÓRIO */}
              <div>
                <label htmlFor="leader-reason" className="block text-xs font-semibold text-slate-300 mb-1">
                  Motivo do Lançamento <span className="text-amber-700">*</span>
                </label>
                <input
                  id="leader-reason"
                  type="text"
                  placeholder="Ex: Líder mais engajado na evangelização"
                  value={leaderReason}
                  onChange={(e) => setLeaderReason(e.target.value)}
                  className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
            </div>

            {/* Ação Sticky na parte inferior */}
            <div className="sticky bottom-0 bg-dark-900/95 backdrop-blur-sm pt-3 pb-1 -mx-1 px-1 border-t border-dark-800/60 mt-3">
              <button
                type="submit"
                disabled={loading || userRole === 'LEADER'}
                className="w-full min-h-12 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-100 font-bold text-sm shadow-lg shadow-amber-500/20 disabled:opacity-50 transition-all active:scale-[0.98]"
              >
                {userRole === 'LEADER' ? 'Lançamento exclusivo para ADM' : loading ? 'Registrando...' : 'Confirmar Pontos do Líder'}
              </button>
            </div>
          </form>
        )}

        {modalTab === 'penalty' && userRole !== 'LEADER' && (
          <form onSubmit={handleSubmitPenalty} className="mt-3 sm:mt-4 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2" aria-label="Alvo do desconto">
                {(['nation', 'tribe'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={penaltyTargetType === type}
                    onClick={() => { setPenaltyTargetType(type); setPenaltyTargetId(''); }}
                    className={`min-h-10 rounded-xl border text-xs font-bold ${penaltyTargetType === type
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : 'bg-dark-950 border-dark-800 text-slate-400'}`}
                  >
                    {type === 'nation' ? 'Nação' : 'Tribo'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="penalty-target" className="block text-xs font-semibold text-slate-300 mb-1">
                  {penaltyTargetType === 'nation' ? 'Nação' : 'Tribo'} que perderá pontos <span className="text-red-700">*</span>
                </label>
                <select
                  id="penalty-target"
                  value={penaltyTargetId}
                  onChange={(event) => setPenaltyTargetId(event.target.value)}
                  className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-red-500"
                  required
                >
                  <option value="">Selecione...</option>
                  {penaltyTargetType === 'nation'
                    ? nations.map((nation) => <option key={nation.id} value={nation.id}>{nation.name}</option>)
                    : tribes.map((tribe) => <option key={tribe.id} value={tribe.id}>{tribe.name} ({tribe.nation?.name || 'Nação'})</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label htmlFor="penalty-points" className="block text-xs font-semibold text-slate-300 mb-1">Pontos a descontar *</label>
                  <input
                    id="penalty-points"
                    type="number"
                    min="1"
                    step="1"
                    value={penaltyPoints}
                    onChange={(event) => setPenaltyPoints(event.target.value === '' ? '' : Number(event.target.value))}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-red-500"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="penalty-date" className="block text-xs font-semibold text-slate-300 mb-1">Data e Hora *</label>
                  <input
                    id="penalty-date"
                    type="datetime-local"
                    value={penaltyScoreDate}
                    onChange={(event) => setPenaltyScoreDate(event.target.value)}
                    className="w-full min-h-11 bg-dark-950 border border-dark-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-red-500"
                    required
                  />
                </div>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900" role="status">
                {penaltyTarget && Number(penaltyPoints) > 0 ? (
                  <>
                    <strong>Impacto: −{penaltyPoints} pontos em {penaltyTarget.name}</strong>
                    {penaltyTargetType === 'tribe' && <span className="block">A nação {penaltyNation?.name || 'correspondente'} também perde {penaltyPoints} pontos.</span>}
                    <span className="block">O ranking de líderes não muda. O saldo pode ficar negativo.</span>
                  </>
                ) : 'Selecione o alvo e os pontos para conferir o desconto antes de confirmar.'}
              </div>

              <div>
                <label htmlFor="penalty-reason" className="block text-xs font-semibold text-slate-300 mb-1">Motivo do desconto *</label>
                <textarea
                  id="penalty-reason"
                  rows={2}
                  value={penaltyReason}
                  onChange={(event) => setPenaltyReason(event.target.value)}
                  placeholder="Ex: Descumprimento de uma regra do Rally"
                  className="w-full bg-dark-950 border border-dark-700 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-100 focus:outline-none focus:border-red-500"
                  required
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-dark-900/95 backdrop-blur-sm pt-3 pb-1 -mx-1 px-1 border-t border-dark-800/60 mt-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-12 py-3 rounded-xl bg-red-700 hover:bg-red-600 text-white font-bold text-sm shadow-md disabled:opacity-50"
              >
                {loading ? 'Registrando...' : 'Confirmar desconto de pontos'}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
