import React from 'react';
import { Bell, CheckCheck, Coins, Gift, Ticket, Trophy } from 'lucide-react';
import { RewardTransaction } from '../types';

interface MessagesViewProps {
  transactions: RewardTransaction[];
  onMarkRead: (id: string) => Promise<void>;
}

export const MessagesView: React.FC<MessagesViewProps> = ({ transactions, onMarkRead }) => {
  const unreadCount = transactions.filter((t) => !t.read).length;

  return (
    <div className="space-y-6 pb-8">
      <section className="bg-gradient-to-l from-[#15124A] to-[#1E1B5E] text-white rounded-b-[32px] md:rounded-3xl p-6 md:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl md:text-3xl font-extrabold">الرسائل والإشعارات</h1>
            <p className="text-xs md:text-sm text-indigo-100 tabular-nums">
              {unreadCount > 0 ? `لديك ${unreadCount} إشعارات غير مقروءة` : 'جميع الإشعارات مقروءة'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Bell className="w-6 h-6" />
          </div>
        </div>
      </section>

      <div className="px-4 md:px-0">
        {transactions.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center shadow-sm border border-slate-100 space-y-2">
            <Gift className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-800">لا توجد رسائل بعد</p>
            <p className="text-xs text-slate-500">
              ستظهر هنا إشعارات المكافآت اليومية، الأرباح من الألعاب، وطلبات الاستبدال.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className={`rounded-2xl p-4 shadow-sm border transition-colors flex items-start justify-between gap-4 ${
                  tx.read ? 'bg-white border-slate-100' : 'bg-blue-50/40 border-blue-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.coinsDelta >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                    }`}
                  >
                    {tx.type === 'game_win' ? (
                      <Trophy className="w-5 h-5" />
                    ) : (
                      <Coins className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-sm text-slate-900">{tx.title}</span>
                      {!tx.read && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-blue-700">جديد</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{tx.description}</p>
                    <div className="flex items-center gap-3 text-xs font-bold tabular-nums pt-0.5">
                      {tx.coinsDelta !== 0 && (
                        <span className={tx.coinsDelta > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {tx.coinsDelta > 0 ? `+${tx.coinsDelta.toLocaleString('en-US')}` : tx.coinsDelta.toLocaleString('en-US')} عملة
                        </span>
                      )}
                      {tx.ticketsDelta !== 0 && (
                        <span className="inline-flex items-center gap-1 text-blue-700">
                          <Ticket className="w-3.5 h-3.5" />
                          {tx.ticketsDelta > 0 ? `+${tx.ticketsDelta}` : tx.ticketsDelta} تذكرة
                        </span>
                      )}
                      <span className="text-slate-400 font-normal">
                        {new Date(tx.createdAtMs).toLocaleTimeString('ar-EG', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {!tx.read && (
                  <button
                    onClick={() => onMarkRead(tx.id)}
                    aria-label="تحديد كمقروء"
                    className="min-h-[40px] min-w-[40px] rounded-xl text-blue-600 hover:bg-blue-100 flex items-center justify-center shrink-0"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
