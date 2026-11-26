import { BookLevel, formatTime, getHourlyRate } from './readingSessionManager';

export interface SessionTransaction {
  id: string;
  description: string;
  amount: number;
  type: 'charge' | 'credit';
  timestamp: string;
}

export interface SessionChargeState {
  sessionId: number;
  bookId: number;
  bookTitle: string;
  bookLevel: BookLevel;
  sessionType: 'reading' | 'listening';
  initialBalance: number;
  currentBalance: number;
  totalCharged: number;
  chargePerMinute: number;
  minutesElapsed: number;
  status: 'active' | 'paused' | 'completed' | 'terminated';
  transactions: SessionTransaction[];
}

export function getChargePerMinute(bookLevel: BookLevel): number {
  return getHourlyRate(bookLevel) / 60;
}

export function getBalanceWarning(currentBalance: number, chargePerMinute: number): string | null {
  if (currentBalance <= 0) {
    return 'Balance exhausted. Please add funds to continue.';
  }
  if (currentBalance <= chargePerMinute * 10) {
    return `Low balance: ~${Math.max(1, Math.floor(currentBalance / chargePerMinute))} minutes remaining.`;
  }
  return null;
}

export function initializeChargeState(
  sessionId: number,
  bookId: number,
  bookTitle: string,
  bookLevel: BookLevel,
  sessionType: 'reading' | 'listening',
  userBalance: number
): SessionChargeState {
  return {
    sessionId,
    bookId,
    bookTitle,
    bookLevel,
    sessionType,
    initialBalance: userBalance,
    currentBalance: userBalance,
    totalCharged: 0,
    chargePerMinute: getChargePerMinute(bookLevel),
    minutesElapsed: 0,
    status: 'active',
    transactions: [],
  };
}

export function processMinuteCharge(state: SessionChargeState, nextMinutes: number): SessionChargeState {
  if (state.status !== 'active') return state;

  const deltaMinutes = Math.max(0, nextMinutes - state.minutesElapsed);
  const charge = Number((deltaMinutes * state.chargePerMinute).toFixed(4));
  const nextBalance = Number((state.currentBalance - charge).toFixed(4));

  if (nextBalance <= 0) {
    return {
      ...state,
      minutesElapsed: nextMinutes,
      currentBalance: 0,
      totalCharged: Number((state.totalCharged + state.currentBalance).toFixed(4)),
      status: 'terminated',
      transactions: [
        {
          id: `txn_${Date.now()}`,
          description: `Minute ${nextMinutes} (${state.sessionType}) - balance exhausted`,
          amount: state.currentBalance,
          type: 'charge',
          timestamp: new Date().toISOString(),
        },
        ...state.transactions,
      ],
    };
  }

  return {
    ...state,
    minutesElapsed: nextMinutes,
    currentBalance: nextBalance,
    totalCharged: Number((state.totalCharged + charge).toFixed(4)),
    transactions: [
      {
        id: `txn_${Date.now()}_${nextMinutes}`,
        description: `Minute ${nextMinutes} (${state.sessionType})`,
        amount: charge,
        type: 'charge',
        timestamp: new Date().toISOString(),
      },
      ...state.transactions,
    ],
  };
}

export function pauseSession(state: SessionChargeState): SessionChargeState {
  return { ...state, status: 'paused' };
}

export function resumeSession(state: SessionChargeState): SessionChargeState {
  return { ...state, status: 'active' };
}

export function completeSession(state: SessionChargeState): SessionChargeState {
  return { ...state, status: 'completed' };
}

export function terminateSession(state: SessionChargeState): SessionChargeState {
  return { ...state, status: 'terminated' };
}

export function getSessionSummary(state: SessionChargeState) {
  return {
    duration: formatTime(state.minutesElapsed),
    totalCharged: state.totalCharged.toFixed(2),
    remainingBalance: state.currentBalance.toFixed(2),
    transactionCount: state.transactions.length,
  };
}
