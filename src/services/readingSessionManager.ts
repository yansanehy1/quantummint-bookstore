export type BookLevel = 'JSS' | 'SSS' | 'OTHER';

export function getHourlyRate(bookLevel: BookLevel): number {
  if (bookLevel === 'JSS') return 1;
  if (bookLevel === 'SSS') return 2;
  return 2.5;
}

export function estimateReadingTime(userBalance: number, bookLevel: BookLevel): number {
  const hourlyRate = getHourlyRate(bookLevel);
  if (userBalance <= 0 || hourlyRate <= 0) return 0;
  return Math.floor((userBalance / hourlyRate) * 60);
}

export function formatTime(minutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(minutes));
  const hrs = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function calculateCharge(minutesSpent: number, hourlyRate: number): number {
  if (minutesSpent <= 0 || hourlyRate <= 0) return 0;
  return Number(((minutesSpent / 60) * hourlyRate).toFixed(4));
}

export function getBalanceWarning(
  remainingBalance: number,
  _chargeAmount: number,
  bookLevel: BookLevel
): string | null {
  const hourlyRate = getHourlyRate(bookLevel);
  if (remainingBalance <= 0) {
    return 'Your balance has been depleted. Please top up your wallet to continue.';
  }
  if (remainingBalance < hourlyRate * 0.25) {
    return `Low balance warning: less than 15 minutes of reading time left (${remainingBalance.toFixed(2)} L remaining).`;
  }
  return null;
}
