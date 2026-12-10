export const APES_MINIMUM_AGE = 35;

function bangkokToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { year: value("year"), month: value("month"), day: value("day") };
}

export function checkAge35(birthDate: unknown): { allowed: boolean; reason: string; age: number | null } {
  if (typeof birthDate !== "string") return { allowed: false, reason: "birth_date_required", age: null };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return { allowed: false, reason: "invalid_birth_date", age: null };
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return { allowed: false, reason: "invalid_birth_date", age: null };
  }
  const today = bangkokToday();
  if (year > today.year || (year === today.year && (month > today.month || (month === today.month && day > today.day)))) {
    return { allowed: false, reason: "invalid_birth_date", age: null };
  }
  let age = today.year - year;
  if (today.month < month || (today.month === month && today.day < day)) age--;
  return { allowed: age >= APES_MINIMUM_AGE, reason: age >= APES_MINIMUM_AGE ? "eligible" : "minimum_age_35_required", age };
}

export async function checkPlayerAge35(admin: any, userId: string) {
  const { data, error } = await admin.from("member_private_details")
    .select("birth_date").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return checkAge35(data?.birth_date);
}