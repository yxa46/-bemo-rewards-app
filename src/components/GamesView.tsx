import React from 'react';
import { Coins, Dices, Gamepad2, HelpCircle, Sparkles, Target, Trophy } from 'lucide-react';
import { MiniGameType } from './modals/MiniGameModal';

interface GamesViewProps {
  coins: number;
  canFreeSpin: boolean;
  onSelectGame: (game: MiniGameType) => void;
}

export const GamesView: React.FC<GamesViewProps> = ({ coins, canFreeSpin, onSelectGame }) => {
  const games = [
    {
      id: 'guess_number' as const,
      title: 'خمّن الرقم',
      subtitle: 'اختر من 1 إلى 5',
      cost: 200,
      prize: 900,
      gradient: 'from-[#581C87] to-[#7E22CE]',
      icon: Target,
    },
    {
      id: 'coin_flip' as const,
      title: 'قلب العملة',
      subtitle: 'وجه أم ذيل؟',
      cost: 100,
      prize: 190,
      gradient: 'from-[#1E3A8A] to-[#2563EB]',
      icon: Coins,
    },
    {
      id: 'pick_card' as const,
      title: 'اختر البطاقة',
      subtitle: '3 بطاقات، 1 فائز',
      cost: 150,
      prize: 450,
      gradient: 'from-[#9D174D] to-[#DB2777]',
      icon: Sparkles,
    },
    {
      id: 'lucky_wheel' as const,
      title: 'عجلة الحظ',
      subtitle: canFreeSpin ? 'لفة مجانية متاحة!' : 'دوّر وفوز',
      cost: canFreeSpin ? 0 : 300,
      prize: 50000,
      gradient: 'from-[#14532D] to-[#15803D]',
      icon: Dices,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Purple Zone Header */}
      <section className="bg-gradient-to-l from-[#4C1D95] to-[#6D28D9] text-white rounded-b-[32px] md:rounded-3xl p-6 md:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl md:text-3xl font-extrabold">منطقة الألعاب</h1>
            <p className="text-xs md:text-sm text-purple-100 leading-relaxed">
              العب واربح العملات — كل لعبة تكلف عملات وتمنح أكثر عند الفوز!
            </p>
            <div className="pt-2 text-xs font-semibold text-amber-200 tabular-nums">
              رصيدك المتاح: {coins.toLocaleString('en-US')} عملة
            </div>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-9 h-9 text-white" />
          </div>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-6">
        <h2 className="font-display text-lg font-extrabold text-slate-900">اختر لعبتك</h2>

        {/* 2x2 on Mobile, 4-col on Desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-5">
          {games.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                onClick={() => onSelectGame(g.id)}
                className={`rounded-3xl bg-gradient-to-b ${g.gradient} text-white p-4 md:p-5 shadow-sm hover:brightness-105 active:scale-[0.98] transition-all flex flex-col justify-between gap-5 text-center`}
              >
                <div className="space-y-2.5 pt-1">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center">
                    <Icon className="w-7 h-7" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="font-display text-base md:text-lg font-extrabold">{g.title}</h3>
                    <p className="text-xs text-white/85">{g.subtitle}</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold tabular-nums">
                    <div className="rounded-xl bg-white/15 py-2 px-1.5 flex items-center justify-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{g.prize.toLocaleString('en-US')}</span>
                    </div>
                    <div className="rounded-xl bg-white/15 py-2 px-1.5 flex items-center justify-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{g.cost === 0 ? 'مجاناً' : g.cost}</span>
                    </div>
                  </div>
                  <div className="w-full py-2 rounded-xl bg-white/20 text-xs font-bold">
                    العب الآن
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* How Games Work */}
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
            <HelpCircle className="w-5 h-5 text-purple-600" />
            <span>كيف تعمل الألعاب؟</span>
          </div>
          <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
            اختر أي لعبة أعلاه، خصم رسوم الدخول يتم تلقائياً من رصيدك عند البدء، وفي حال الفوز تضاف الجائزة فوراً إلى محفظتك وتزيد نقاطك في لوحة المتصدرين. يمكنك دائماً شحن رصيدك مجاناً عبر مشاهدة الإعلانات أو إكمال المهام اليومية.
          </p>
        </div>
      </div>
    </div>
  );
};
