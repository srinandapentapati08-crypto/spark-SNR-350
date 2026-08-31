/** Return a time-appropriate greeting string for the given Date. */
export function getGreeting(date: Date): string {
  const h = date.getHours();
  if (h < 5)  return "Good Night";
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  if (h < 21) return "Good Evening";
  return "Good Night";
}
