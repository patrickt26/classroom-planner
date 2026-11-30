const noticeWindowDays = 30;

export function getUpcomingErasureDate(archivedAt: string, now: Date) {
  const anniversary = new Date(archivedAt);
  const month = anniversary.getUTCMonth();
  anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 2);
  if (anniversary.getUTCMonth() !== month) {
    anniversary.setUTCDate(0);
  }

  const noticeEnd = new Date(now);
  noticeEnd.setUTCDate(noticeEnd.getUTCDate() + noticeWindowDays);
  return anniversary >= now && anniversary <= noticeEnd ? anniversary : null;
}
