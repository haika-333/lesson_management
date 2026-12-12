import dayjs, { Dayjs } from "dayjs";
import { Timestamp } from "firebase/firestore";
import { isHoliday } from "@holiday-jp/holiday_jp";

export type LessonStatus = "scheduled" | "attended" | "absent" | "cancelled";

export interface Lesson {
  id: string;
  studentId: string;
  date: Dayjs;
  status: LessonStatus;
  // 年間カウント対象か（単発レッスンは false）
  countable: boolean;
}

// 上限にカウントする状態（出席・当日欠席）
export const COUNTED_STATUSES: LessonStatus[] = ["attended", "absent"];

export interface ContractYearRange {
  start: Dayjs;
  end: Dayjs;
}

// 入学日を起点とした「現在の契約年」の範囲 [start, end)
export function getContractYearRange(
  startDate: Dayjs,
  now: Dayjs = dayjs()
): ContractYearRange {
  // カウント開始日より前は、開始日から1年を範囲にする（開始日までは消化0になる）
  if (now.isBefore(startDate, "day")) {
    const start = startDate.startOf("day");
    return { start, end: start.add(1, "year") };
  }
  const anniversary = startDate.year(now.year()).startOf("day");
  const start = anniversary.isAfter(now, "day")
    ? anniversary.subtract(1, "year")
    : anniversary;
  return { start, end: start.add(1, "year") };
}

// 指定範囲内でカウント対象のレッスン数（消化数）
export function countConsumed(
  lessons: Lesson[],
  range: ContractYearRange
): number {
  return lessons.filter(
    (l) =>
      l.countable &&
      COUNTED_STATUSES.includes(l.status) &&
      !l.date.isBefore(range.start, "day") &&
      l.date.isBefore(range.end, "day")
  ).length;
}

// Firestore ドキュメントから Lesson へ整形（欠損に強い既定値付き）
export function toLesson(
  id: string,
  data: {
    studentId?: string;
    date?: Timestamp;
    status?: LessonStatus;
    countable?: boolean;
  }
): Lesson {
  return {
    id,
    studentId: data.studentId ?? "",
    date: data.date ? dayjs(data.date.toDate()) : dayjs(0),
    status: data.status ?? "scheduled",
    countable: data.countable ?? true,
  };
}

// from〜until（両端を含む）のうち、指定した曜日（0=日曜）の日付を古い順に並べる。祝日は除く
export function listWeekdayDates(
  dayOfWeek: number,
  from: Dayjs,
  until: Dayjs
): Dayjs[] {
  const dates: Dayjs[] = [];
  const offset = (dayOfWeek - from.day() + 7) % 7;
  let cursor = from.startOf("day").add(offset, "day");
  while (!cursor.isAfter(until, "day")) {
    if (!isHoliday(cursor.toDate())) dates.push(cursor);
    cursor = cursor.add(1, "week");
  }
  return dates;
}
