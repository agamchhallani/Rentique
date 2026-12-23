function addHours(date, hours) {
  const base = new Date(date);
  const baseMs = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return new Date(baseMs + (Number(hours) || 0) * 60 * 60 * 1000);
}

function addDays(date, days) {
  const base = new Date(date);
  const baseMs = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return new Date(baseMs + (Number(days) || 0) * 24 * 60 * 60 * 1000);
}

function calculateDurationInDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffMs = end.getTime() - start.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 1;
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, days);
}

function calculateDurationInHours(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffMs = end.getTime() - start.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 1;
  return Math.ceil(diffMs / (1000 * 60 * 60));
}

function isOverlapping(startA, endA, startB, endB) {
  const sA = new Date(startA).getTime();
  const eA = new Date(endA).getTime();
  const sB = new Date(startB).getTime();
  const eB = new Date(endB).getTime();
  if ([sA, eA, sB, eB].some(Number.isNaN)) return false;
  return sA < eB && eA > sB;
}

function calculateLateFee(scheduledEndDate, actualReturnDate, dailyRate, lateFeePercentDaily = 15) {
  const scheduled = new Date(scheduledEndDate);
  const actual = actualReturnDate ? new Date(actualReturnDate) : new Date();
  const overdueMs = actual.getTime() - scheduled.getTime();

  if (Number.isNaN(overdueMs) || overdueMs <= 60 * 60 * 1000) return 0;

  const overdueDays = Math.ceil(overdueMs / (1000 * 60 * 60 * 24));
  const rate = Math.max(0, Number(dailyRate) || 0);
  const pct = Math.max(0, Number(lateFeePercentDaily) || 0);
  const dailyPenalty = (rate * pct) / 100;
  return Math.round(overdueDays * dailyPenalty);
}

module.exports = {
  addHours,
  addDays,
  calculateDurationInDays,
  calculateDurationInHours,
  isOverlapping,
  calculateLateFee
};
