import React, { useState } from 'react';
import { CheckCircle2, Coins, Ticket, X } from 'lucide-react';
import { TASKS_CATALOG } from '../../data/catalog';
import { TaskItem } from '../../types';

interface TasksModalProps {
  isOpen: boolean;
  completedTasks: string[];
  onClose: () => void;
  onClaimTask: (task: TaskItem) => Promise<void>;
}

export const TasksModal: React.FC<TasksModalProps> = ({
  isOpen,
  completedTasks,
  onClose,
  onClaimTask,
}) => {
  const [claimingId, setClaimingId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClaim = async (task: TaskItem) => {
    if (claimingId || completedTasks.includes(task.id)) return;
    setClaimingId(task.id);
    try {
      await onClaimTask(task);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-xl font-bold text-slate-900">المهام والمكافآت</h3>
            <p className="text-xs text-slate-500 tabular-nums">
              أكملت {completedTasks.length} من {TASKS_CATALOG.length} مهام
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

        <div className="p-5 space-y-3 overflow-y-auto">
          {TASKS_CATALOG.map((task) => {
            const done = completedTasks.includes(task.id);
            return (
              <div
                key={task.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-900 text-sm">{task.title}</h4>
                  <p className="text-xs text-slate-600">{task.description}</p>
                  <div className="flex items-center gap-3 text-xs font-semibold text-amber-700 tabular-nums pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" /> +{task.rewardCoins} عملة
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1 text-blue-700">
                      <Ticket className="w-3.5 h-3.5" /> +{task.rewardTickets} تذكرة
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleClaim(task)}
                  disabled={done || claimingId === task.id}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    done
                      ? 'bg-emerald-100 text-emerald-800 cursor-default'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {done ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> مكتملة
                    </span>
                  ) : claimingId === task.id ? (
                    'جاري...'
                  ) : (
                    task.actionLabel
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
