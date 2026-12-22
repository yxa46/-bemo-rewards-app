import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coins, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { WHEEL_SEGMENTS } from '../../data/catalog';
import { auth } from '../../firebase';

export type MiniGameType = 'coin_flip' | 'guess_number' | 'lucky_wheel' | 'pick_card' | null;

interface ServerGameOutcome {
  roundId: string;
  cost: number;
  won: number;
  isFreeSpin?: boolean;
  canFreeSpin?: boolean;
  outcome: {
    result?: 'heads' | 'tails';
    target?: number;
    winningIndex?: number;
    segmentIndex?: number;
  };
}

interface MiniGameModalProps {
  game: MiniGameType;
  coins: number;
  canFreeSpin: boolean;
  onClose: () => void;
  onSyncFreeSpin?: (available: boolean) => void;
  onFinishGame: (params: {
    title: string;
    cost: number;
    won: number;
    isFreeSpin?: boolean;
  }) => Promise<void>;
}

export const MiniGameModal: React.FC<MiniGameModalProps> = ({
  game,
  coins,
  canFreeSpin,
  onClose,
  onSyncFreeSpin,
  onFinishGame,
}) => {
  const [busy, setBusy] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultWon, setResultWon] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Coin flip state
  const [coinSide, setCoinSide] = useState<'heads' | 'tails'>('heads');
  // Guess number state
  const [pickedNumber, setPickedNumber] = useState<number>(3);
  // Wheel rotation state
  const [wheelDeg, setWheelDeg] = useState(0);
  // Card state
  const [winningCardIdx, setWinningCardIdx] = useState<number | null>(null);
  const [chosenCardIdx, setChosenCardIdx] = useState<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const resetOutcome = () => {
    setResultText(null);
    setResultWon(0);
    setErrorText(null);
    setWinningCardIdx(null);
    setChosenCardIdx(null);
  };

  useEffect(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setBusy(false);
    setCoinSide('heads');
    setPickedNumber(3);
    setWheelDeg(0);
    resetOutcome();
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [game]);

  if (!game) return null;

  const playOnServerIfSignedIn = async (payload: {
    gameType: Exclude<MiniGameType, null>;
    choice?: 'heads' | 'tails' | number;
    isFreeSpin?: boolean;
  }): Promise<ServerGameOutcome | null> => {
    const user = auth.currentUser;
    if (!user) return null;

    const token = await user.getIdToken();
    const resp = await fetch('/api/games/play', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await resp.json().catch(() => ({}))) as ServerGameOutcome & {
      error?: string;
      canFreeSpin?: boolean;
    };

    if (!resp.ok) {
      if (data.canFreeSpin === false) {
        onSyncFreeSpin?.(false);
      }
      throw new Error(data.error || 'تعذر تنفيذ الجولة على الخادم.');
    }

    if (typeof data.canFreeSpin === 'boolean') {
      onSyncFreeSpin?.(data.canFreeSpin);
    }

    return data;
  };

  const handlePlayCoinFlip = async () => {
    const cost = 100;
    if (busy || coins < cost) return;
    setBusy(true);
    resetOutcome();

    try {
      const serverRes = await playOnServerIfSignedIn({
        gameType: 'coin_flip',
        choice: coinSide,
      });

      const outcome: 'heads' | 'tails' = serverRes?.outcome.result
        ? serverRes.outcome.result
        : Math.random() < 0.5
        ? 'heads'
        : 'tails';
      const won = serverRes ? serverRes.won : outcome === coinSide ? 190 : 0;
      const finalCost = serverRes ? serverRes.cost : cost;

      timeoutRef.current = window.setTimeout(async () => {
        try {
          await onFinishGame({
            title: 'قلب العملة',
            cost: finalCost,
            won,
          });
          setResultWon(won);
          setResultText(
            won > 0
              ? `جاءت النتيجة (${outcome === 'heads' ? 'وجه' : 'ذيل'}) — ربحت 190 عملة!`
              : `جاءت النتيجة (${outcome === 'heads' ? 'وجه' : 'ذيل'}) — حاول مرة أخرى.`
          );
        } catch {
          setErrorText('تعذر حفظ نتيجة الجولة في الخادم، حاول مجدداً.');
        } finally {
          setBusy(false);
        }
      }, 650);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'تعذر بدء الجولة.');
      setBusy(false);
    }
  };

  const handlePlayGuessNumber = async () => {
    const cost = 200;
    if (busy || coins < cost) return;
    setBusy(true);
    resetOutcome();

    try {
      const serverRes = await playOnServerIfSignedIn({
        gameType: 'guess_number',
        choice: pickedNumber,
      });

      const target =
        typeof serverRes?.outcome.target === 'number'
          ? serverRes.outcome.target
          : Math.floor(Math.random() * 5) + 1;
      const won = serverRes ? serverRes.won : target === pickedNumber ? 900 : 0;
      const finalCost = serverRes ? serverRes.cost : cost;

      timeoutRef.current = window.setTimeout(async () => {
        try {
          await onFinishGame({
            title: 'خمّن الرقم',
            cost: finalCost,
            won,
          });
          setResultWon(won);
          setResultText(
            won > 0
              ? `تخمين صحيح! الرقم الفائز هو ${target} — ربحت 900 عملة!`
              : `الرقم الفائز كان ${target}. حظاً أوفر في الجولة القادمة.`
          );
        } catch {
          setErrorText('تعذر حفظ نتيجة الجولة في الخادم، حاول مجدداً.');
        } finally {
          setBusy(false);
        }
      }, 550);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'تعذر بدء الجولة.');
      setBusy(false);
    }
  };

  const handleSpinWheel = async () => {
    const isFree = canFreeSpin;
    const cost = isFree ? 0 : 300;
    if (busy || coins < cost) return;
    setBusy(true);
    resetOutcome();

    try {
      const serverRes = await playOnServerIfSignedIn({
        gameType: 'lucky_wheel',
        isFreeSpin: isFree,
      });

      let idx = 0;
      if (typeof serverRes?.outcome.segmentIndex === 'number') {
        idx = serverRes.outcome.segmentIndex;
      } else {
        const weights = [26, 16, 24, 6, 18, 10, 14, 1];
        const totalW = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * totalW;
        for (let i = 0; i < weights.length; i += 1) {
          r -= weights[i];
          if (r <= 0) {
            idx = i;
            break;
          }
        }
      }

      const segmentAngle = 360 / WHEEL_SEGMENTS.length;
      const targetRotation = wheelDeg + 1440 + (360 - idx * segmentAngle - segmentAngle / 2);
      setWheelDeg(targetRotation);

      const prize = serverRes ? serverRes.won : WHEEL_SEGMENTS[idx].value;
      const finalCost = serverRes ? serverRes.cost : cost;

      timeoutRef.current = window.setTimeout(async () => {
        try {
          await onFinishGame({
            title: 'عجلة الحظ',
            cost: finalCost,
            won: prize,
            isFreeSpin: isFree,
          });
          setResultWon(prize);
          setResultText(`توقفت العجلة على ${prize.toLocaleString('en-US')} عملة!`);
        } catch {
          setErrorText('تعذر حفظ نتيجة العجلة في الخادم، حاول مجدداً.');
        } finally {
          setBusy(false);
        }
      }, 2400);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'تعذر تدوير العجلة.');
      setBusy(false);
    }
  };

  const handlePickCard = async (cardIndex: number) => {
    const cost = 150;
    if (busy || winningCardIdx !== null || coins < cost) return;
    setBusy(true);
    resetOutcome();

    try {
      const serverRes = await playOnServerIfSignedIn({
        gameType: 'pick_card',
        choice: cardIndex,
      });

      const winner =
        typeof serverRes?.outcome.winningIndex === 'number'
          ? serverRes.outcome.winningIndex
          : Math.floor(Math.random() * 3);
      const won = serverRes ? serverRes.won : winner === cardIndex ? 450 : 0;
      const finalCost = serverRes ? serverRes.cost : cost;

      timeoutRef.current = window.setTimeout(async () => {
        try {
          await onFinishGame({
            title: 'اختر البطاقة',
            cost: finalCost,
            won,
          });
          setChosenCardIdx(cardIndex);
          setWinningCardIdx(winner);
          setResultWon(won);
          setResultText(
            won > 0
              ? 'مبروك! اخترت بطاقة الجوكر الفائزة وربحت 450 عملة!'
              : 'كانت البطاقة الفائزة في موضع آخر. اخلط البطاقات وجرّب مرة أخرى!'
          );
        } catch {
          setErrorText('تعذر حفظ نتيجة البطاقة في الخادم، حاول مجدداً.');
        } finally {
          setBusy(false);
        }
      }, 550);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'تعذر بدء الجولة.');
      setBusy(false);
    }
  };

  const titles: Record<Exclude<MiniGameType, null>, string> = {
    coin_flip: 'قلب العملة',
    guess_number: 'خمّن الرقم',
    lucky_wheel: 'عجلة الحظ',
    pick_card: 'اختر البطاقة',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{titles[game]}</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              رصيدك الحالي: {coins.toLocaleString('en-US')} عملة
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {game === 'coin_flip' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  setCoinSide('heads');
                  if (!busy) resetOutcome();
                }}
                className={`min-h-[52px] rounded-2xl font-bold text-sm border transition-all ${
                  coinSide === 'heads'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                وجه (Heads)
              </button>
              <button
                onClick={() => {
                  setCoinSide('tails');
                  if (!busy) resetOutcome();
                }}
                className={`min-h-[52px] rounded-2xl font-bold text-sm border transition-all ${
                  coinSide === 'tails'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                ذيل (Tails)
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-4 py-3 tabular-nums">
              <span>تكلفة اللعب: 100 عملة</span>
              <span className="font-bold text-amber-600">الجائزة: 190 عملة</span>
            </div>
            <button
              onClick={handlePlayCoinFlip}
              disabled={busy || coins < 100}
              className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm transition-colors"
            >
              {busy ? 'جاري قلب العملة...' : coins < 100 ? 'رصيد غير كافٍ' : 'اقلب العملة (100 عملة)'}
            </button>
          </div>
        )}

        {game === 'guess_number' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 text-center">اختر رقماً من 1 إلى 5:</p>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    setPickedNumber(n);
                    if (!busy) resetOutcome();
                  }}
                  className={`min-h-[48px] rounded-2xl font-bold text-lg tabular-nums border transition-all ${
                    pickedNumber === n
                      ? 'bg-purple-700 text-white border-purple-700'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-4 py-3 tabular-nums">
              <span>تكلفة اللعب: 200 عملة</span>
              <span className="font-bold text-purple-700">الجائزة: 900 عملة</span>
            </div>
            <button
              onClick={handlePlayGuessNumber}
              disabled={busy || coins < 200}
              className="w-full min-h-[48px] rounded-2xl bg-purple-700 hover:bg-purple-800 disabled:bg-slate-300 text-white font-bold text-sm transition-colors"
            >
              {busy ? 'جاري السحب...' : coins < 200 ? 'رصيد غير كافٍ' : 'تأكيد الرقم (200 عملة)'}
            </button>
          </div>
        )}

        {game === 'lucky_wheel' && (
          <div className="space-y-4 text-center">
            <div className="relative mx-auto w-56 h-56 flex items-center justify-center">
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-red-600" />
              <div
                className="w-52 h-52 rounded-full border-4 border-amber-400 shadow-lg overflow-hidden transition-transform duration-[2300ms] ease-out"
                style={{ transform: `rotate(${wheelDeg}deg)` }}
              >
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  {WHEEL_SEGMENTS.map((seg, i) => {
                    const angle = 360 / WHEEL_SEGMENTS.length;
                    const startAngle = (i * angle - 90) * (Math.PI / 180);
                    const endAngle = ((i + 1) * angle - 90) * (Math.PI / 180);
                    const x1 = 50 + 50 * Math.cos(startAngle);
                    const y1 = 50 + 50 * Math.sin(startAngle);
                    const x2 = 50 + 50 * Math.cos(endAngle);
                    const y2 = 50 + 50 * Math.sin(endAngle);
                    const mid = ((i + 0.5) * angle - 90) * (Math.PI / 180);
                    const tx = 50 + 33 * Math.cos(mid);
                    const ty = 50 + 33 * Math.sin(mid);
                    return (
                      <g key={seg.label}>
                        <path
                          d={`M50,50 L${x1},${y1} A50,50 0 0,1 ${x2},${y2} Z`}
                          fill={seg.color}
                        />
                        <text
                          x={tx}
                          y={ty}
                          fill="#ffffff"
                          fontSize="6.5"
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          {seg.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="50" cy="50" r="10" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="2" />
                </svg>
              </div>
            </div>

            <button
              onClick={handleSpinWheel}
              disabled={busy || (!canFreeSpin && coins < 300)}
              className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm transition-colors"
            >
              {busy
                ? 'العجلة تدور...'
                : canFreeSpin
                ? 'تدوير مجاني يومي'
                : coins < 300
                ? 'رصيد غير كافٍ (300 عملة)'
                : 'تدوير العجلة (300 عملة)'}
            </button>
          </div>
        )}

        {game === 'pick_card' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 text-center">
              {winningCardIdx !== null
                ? 'تم كشف البطاقات! اخلط البطاقات لبدء جولة جديدة:'
                : 'اختر إحدى البطاقات الثلاث للفوز:'}
            </p>
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((idx) => {
                const revealed = winningCardIdx !== null;
                const isWinner = winningCardIdx === idx;
                const isChosen = chosenCardIdx === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => handlePickCard(idx)}
                    disabled={busy || revealed || coins < 150}
                    className={`h-28 rounded-2xl border-2 font-bold flex flex-col items-center justify-center gap-1 transition-all ${
                      revealed
                        ? isWinner
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-700 cursor-default'
                          : isChosen
                          ? 'bg-rose-50 border-rose-400 text-rose-700 cursor-default'
                          : 'bg-slate-50 border-slate-200 text-slate-400 cursor-default'
                        : 'bg-gradient-to-br from-rose-600 to-pink-700 border-rose-500 text-white hover:scale-[1.02] disabled:opacity-50'
                    }`}
                  >
                    {revealed ? (
                      <>
                        {isWinner ? <Trophy className="w-6 h-6" /> : <X className="w-6 h-6" />}
                        <span className="text-xs">{isWinner ? 'فائز' : 'فارغة'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-6 h-6" />
                        <span className="text-xs">بطاقة {idx + 1}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            {winningCardIdx !== null && (
              <button
                onClick={resetOutcome}
                className="w-full min-h-[44px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>اخلط البطاقات لجولة جديدة</span>
              </button>
            )}
            <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-4 py-3 tabular-nums">
              <span>تكلفة اللعب: 150 عملة</span>
              <span className="font-bold text-rose-600">الجائزة: 450 عملة</span>
            </div>
          </div>
        )}

        {errorText && (
          <div className="rounded-2xl p-4 text-sm font-semibold flex items-center gap-2 bg-rose-50 text-rose-800 border border-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        {resultText && (
          <div
            className={`rounded-2xl p-4 text-sm font-semibold flex items-center gap-2 ${
              resultWon > 0
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Coins className="w-5 h-5 shrink-0" />
            <span>{resultText}</span>
          </div>
        )}
      </div>
    </div>
  );
};
