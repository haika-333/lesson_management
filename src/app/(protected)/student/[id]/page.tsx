"use client";

import Panel from "@/components/panel";
import { Box, Divider, Typography } from "@mui/material";
import { db } from "@/firebase";
import { ChangeEvent, useEffect, useState } from "react";
import {
  doc,
  getDoc,
  DocumentData,
  Timestamp,
  collection,
  query,
  where,
  getDocs,
  writeBatch,
} from "firebase/firestore";
import { CardTitle, SectionTitle } from "@/components/title";
import { notFound, useParams, useRouter } from "next/navigation";
import dayjs, { Dayjs } from "dayjs";
import {
  DateCalendar,
  LocalizationProvider,
  PickersDay,
} from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { MainBtn, SubBtn } from "@/components/button";
import { theme } from "@/library/theme";
import {
  CustomCheckbox,
  CustomPulldown,
  CustomTextField,
} from "@/components/input";
import { Notice } from "@/components/notice";
import { prefList, weekdayList } from "@/library/fixed-data";
import { useAuth } from "@/app/context/auth-context";
import {
  COUNTED_STATUSES,
  countConsumed,
  getContractYearRange,
  listWeekdayDates,
  toLesson,
  type Lesson,
} from "@/utils/lesson";
import { getCurrentTermEndDate } from "@/utils/calendar";

const DATE_INPUT_FORMAT = "YYYY-MM-DD";

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <Box
      component="span"
      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
    >
      <Box
        component="span"
        sx={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          backgroundColor: color,
        }}
      />
      {label}
    </Box>
  );
}

export default function StudentId() {
  const { user } = useAuth();
  const params = useParams();
  const id = params["id"] as string;
  const router = useRouter();
  // 日付入力欄の値は端末の時刻帯（日本時間）の日付にする。toISOString は UTC になり1日ずれるため使わない
  const defaultDate = dayjs().format(DATE_INPUT_FORMAT);
  const [student, setStudent] = useState<DocumentData>({
    lastName: "",
    firstName: "",
    lastNameKana: "",
    firstNameKana: "",
    age: "",
    startDate: defaultDate,
    countStartDate: defaultDate,
    maxCount: 0,
    dayOfWeek: 0,
    hour: 0,
    minute: 0,
    gender: 0,
    pref: 0,
    city: "",
    street: "",
    building: "",
    isWithdrawn: false,
  });
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null); //カレンダーで選択した値
  const [lessons, setLessons] = useState<Lesson[]>([]); //この生徒の既存レッスン
  const [scheduledDraft, setScheduledDraft] = useState<
    { date: Dayjs; countable: boolean }[]
  >([]); //編集中の予定日（countable=false は単発）
  const [singleMode, setSingleMode] = useState(false); //カレンダー登録モード（true=単発）
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState("");
  const [isNotFound, setIsNotFound] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (id === "0") return;

    const fetchStudent = async () => {
      const docRef = doc(db, "users", user.uid, "students", id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        setIsNotFound(true);
        return;
      }
      const data = docSnap.data();
      setStudent({
        lastName: data.lastName ?? "",
        firstName: data.firstName ?? "",
        lastNameKana: data.lastNameKana ?? "",
        firstNameKana: data.firstNameKana ?? "",
        age: data.age ?? "",
        startDate: data.startDate
          ? dayjs(data.startDate.toDate()).format(DATE_INPUT_FORMAT)
          : defaultDate,
        countStartDate: data.countStartDate
          ? dayjs(data.countStartDate.toDate()).format(DATE_INPUT_FORMAT)
          : data.startDate
          ? dayjs(data.startDate.toDate()).format(DATE_INPUT_FORMAT)
          : defaultDate,
        maxCount: data.maxCount ?? 0,
        dayOfWeek: data.dayOfWeek ?? 0,
        hour: data.hour ?? 0,
        minute: data.minute ?? 0,
        gender: data.gender ?? 0,
        pref: data.pref ?? 0,
        city: data.city ?? "",
        street: data.street ?? "",
        building: data.building ?? "",
        isWithdrawn: data.isWithdrawn ?? false,
      });

      const q = query(
        collection(db, "users", user.uid, "lessons"),
        where("studentId", "==", id)
      );
      const lessonSnap = await getDocs(q);
      const fetched = lessonSnap.docs.map((d) => toLesson(d.id, d.data()));
      setLessons(fetched);
      setScheduledDraft(
        fetched
          .filter((l) => l.status === "scheduled")
          .map((l) => ({ date: l.date, countable: l.countable }))
      );
    };
    fetchStudent();
    // defaultDate は描画毎の値なので依存に含めない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id]);

  const handleTextField = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setStudent((prevState) => ({
      ...prevState,
      [name]: value,
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  // ひらがな(長音符を含む)のみ許可
  const KANA_REGEX = /^[぀-ゟー]+$/;

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};

    if (!String(student.lastName).trim()) e.lastName = "姓を入力してください";
    if (!String(student.firstName).trim()) e.firstName = "名を入力してください";

    if (!String(student.lastNameKana ?? "").trim()) {
      e.lastNameKana = "ふりがな(姓)を入力してください";
    } else if (!KANA_REGEX.test(student.lastNameKana)) {
      e.lastNameKana = "ひらがなで入力してください";
    }
    if (!String(student.firstNameKana ?? "").trim()) {
      e.firstNameKana = "ふりがな(名)を入力してください";
    } else if (!KANA_REGEX.test(student.firstNameKana)) {
      e.firstNameKana = "ひらがなで入力してください";
    }

    const ageNum = Number(student.age);
    if (
      student.age === "" ||
      student.age === null ||
      student.age === undefined
    ) {
      e.age = "年齢を入力してください";
    } else if (!Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
      e.age = "0〜120の整数で入力してください";
    }

    const maxCountNum = Number(student.maxCount);
    if (
      student.maxCount === "" ||
      student.maxCount === null ||
      student.maxCount === undefined
    ) {
      e.maxCount = "レッスン回数上限を入力してください";
    } else if (!Number.isInteger(maxCountNum) || maxCountNum < 1) {
      e.maxCount = "1以上の整数で入力してください";
    }

    const hourNum = Number(student.hour);
    if (
      student.hour === "" ||
      student.hour === null ||
      student.hour === undefined
    ) {
      e.hour = "時を入力してください";
    } else if (!Number.isInteger(hourNum) || hourNum < 0 || hourNum > 23) {
      e.hour = "0〜23で入力してください";
    }

    const minuteNum = Number(student.minute);
    if (
      student.minute === "" ||
      student.minute === null ||
      student.minute === undefined
    ) {
      e.minute = "分を入力してください";
    } else if (
      !Number.isInteger(minuteNum) ||
      minuteNum < 0 ||
      minuteNum > 59
    ) {
      e.minute = "0〜59で入力してください";
    }

    if (!student.startDate || !dayjs(student.startDate).isValid()) {
      e.startDate = "入学日を入力してください";
    }

    if (!student.countStartDate || !dayjs(student.countStartDate).isValid()) {
      e.countStartDate = "カウント開始日を入力してください";
    }

    return e;
  };

  const handleCalendar = (day: Dayjs) => {
    const startOfToday = dayjs().startOf("day");
    // 過去日は予定にできない
    if (day.isBefore(startOfToday, "day")) return;
    // 既に出席/欠席が登録済みの日は変更できない
    const consumedOnDay = lessons.some(
      (l) => COUNTED_STATUSES.includes(l.status) && l.date.isSame(day, "day")
    );
    if (consumedOnDay) return;

    setScheduledDraft((prev) => {
      const exists = prev.some((d) => d.date.isSame(day, "day"));
      return exists
        ? prev.filter((d) => !d.date.isSame(day, "day")) // クリックで削除
        : [...prev, { date: day, countable: !singleMode }]; // クリックで追加
    });
    setSelectedDate(day);
  };

  // レッスン曜日の日付を、今日から今の期の終わりまでまとめて予定に入れる（祝日・入れ済み・出欠済みの日は飛ばす）
  const fillWeekdaySchedule = () => {
    const termEnd = dayjs(getCurrentTermEndDate());
    const candidates = listWeekdayDates(
      Number(student.dayOfWeek),
      dayjs(),
      termEnd
    ).filter(
      (day) =>
        !scheduledDraft.some((d) => d.date.isSame(day, "day")) &&
        !lessons.some(
          (l) => COUNTED_STATUSES.includes(l.status) && l.date.isSame(day, "day")
        )
    );
    setScheduledDraft((prev) => [
      ...prev,
      ...candidates.map((day) => ({ date: day, countable: !singleMode })),
    ]);
    setNoticeMessage(
      candidates.length > 0
        ? `${candidates.length}日分を予定に入れました（${termEnd.format("M/D")}まで）。保存すると確定します`
        : "新しく入れる日はありませんでした"
    );
    setSnackbarOpen(true);
  };

  //スケジュール・出欠をハイライト
  const CustomDay = (props: { day: Dayjs }) => {
    const { day, ...other } = props;

    const draftEntry = scheduledDraft.find((d) => d.date.isSame(day, "day"));
    const isScheduled = !!draftEntry;
    const attendedLesson = lessons.find(
      (l) => l.status === "attended" && l.date.isSame(day, "day")
    );
    const absentLesson = lessons.find(
      (l) => l.status === "absent" && l.date.isSame(day, "day")
    );
    const isAttended = !!attendedLesson;
    const isAbsent = !!absentLesson;
    // 単発（年間カウント外）レッスン
    const isSingle =
      (draftEntry && !draftEntry.countable) ||
      (attendedLesson && !attendedLesson.countable) ||
      (absentLesson && !absentLesson.countable);

    return (
      <PickersDay
        onDaySelect={() => {}}
        outsideCurrentMonth={false}
        isFirstVisibleCell={false}
        isLastVisibleCell={false}
        {...other}
        day={day}
        selected={selectedDate?.isSame(day, "day")}
        sx={{
          fontFamily: theme.typography.fontFamily,
          fontWeight: "700 !important",
          backgroundColor: isAttended
            ? `${theme.palette.primary.light} !important`
            : isScheduled
            ? draftEntry?.countable
              ? `${theme.palette.primary.main} !important`
              : `${theme.palette.secondary.main} !important`
            : "transparent !important",
          color: "black !important",
          borderRadius: "50%",
          border: isSingle
            ? `2px dashed ${theme.palette.secondary.dark} !important`
            : isAbsent
            ? `1px dotted ${theme.palette.primary.main} !important`
            : undefined,
        }}
        onClick={() => handleCalendar(day)}
      />
    );
  };

  const registData = async () => {
    if (!user) return;

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const studentData = {
      lastName: student.lastName,
      firstName: student.firstName,
      lastNameKana: student.lastNameKana,
      firstNameKana: student.firstNameKana,
      age: student.age,
      gender: student.gender,
      pref: student.pref,
      city: student.city,
      street: student.street,
      building: student.building,
      dayOfWeek: student.dayOfWeek,
      hour: student.hour,
      minute: student.minute,
      maxCount: student.maxCount,
      isWithdrawn: student.isWithdrawn,
      startDate: Timestamp.fromDate(
        dayjs(student.startDate).startOf("day").toDate()
      ),
      countStartDate: Timestamp.fromDate(
        dayjs(student.countStartDate).startOf("day").toDate()
      ),
    };

    const studentsRef = collection(db, "users", user.uid, "students");
    const studentRef = id === "0" ? doc(studentsRef) : doc(studentsRef, id);
    const studentId = studentRef.id;

    const batch = writeBatch(db);
    if (id === "0") {
      batch.set(studentRef, studentData);
    } else {
      batch.update(studentRef, studentData);
    }

    // 予定レッスンの差分反映（出席/欠席済みは触らない）
    const hourNum = Number(student.hour);
    const minuteNum = Number(student.minute);
    const existingScheduled = lessons.filter((l) => l.status === "scheduled");

    const toCreate = scheduledDraft.filter(
      (d) => !existingScheduled.some((l) => l.date.isSame(d.date, "day"))
    );
    const toDelete = existingScheduled.filter(
      (l) => !scheduledDraft.some((d) => d.date.isSame(l.date, "day"))
    );
    // 日付は同じだが単発フラグが変わったもの、または今日以降でレッスン時間が変わったもの
    const startOfToday = dayjs().startOf("day");
    const withLessonTime = (date: Dayjs) =>
      date.startOf("day").hour(hourNum).minute(minuteNum).second(0);
    const isTimeChanged = (l: Lesson) =>
      !l.date.isBefore(startOfToday) &&
      !l.date.isSame(withLessonTime(l.date), "minute");
    const toUpdate = existingScheduled.filter((l) => {
      const d = scheduledDraft.find((d) => d.date.isSame(l.date, "day"));
      return d && (d.countable !== l.countable || isTimeChanged(l));
    });

    const lessonsRef = collection(db, "users", user.uid, "lessons");
    toCreate.forEach((d) => {
      batch.set(doc(lessonsRef), {
        studentId,
        date: Timestamp.fromDate(withLessonTime(d.date).toDate()),
        status: "scheduled",
        countable: d.countable,
      });
    });
    toUpdate.forEach((l) => {
      const d = scheduledDraft.find((d) => d.date.isSame(l.date, "day"));
      if (!d) return;
      batch.update(doc(lessonsRef, l.id), {
        countable: d.countable,
        ...(isTimeChanged(l) && {
          date: Timestamp.fromDate(withLessonTime(l.date).toDate()),
        }),
      });
    });
    toDelete.forEach((l) => {
      batch.delete(doc(lessonsRef, l.id));
    });

    await batch.commit();

    setNoticeMessage("保存しました");
    setSnackbarOpen(true);
    setTimeout(() => router.back(), 1500);
  };

  if (isNotFound) {
    notFound();
  }

  const contractRange =
    student.countStartDate && dayjs(student.countStartDate).isValid()
      ? getContractYearRange(dayjs(student.countStartDate))
      : null;
  const consumed = contractRange ? countConsumed(lessons, contractRange) : 0;

  return (
    <Box sx={{ width: "100%" }}>
      <Panel>
        <CardTitle label="生徒情報" />
        <SectionTitle label="基本情報" />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
            rowGap: 2,
            columnGap: 3,
            marginBottom: 3,
          }}
        >
          <CustomTextField
            label="姓"
            name="lastName"
            value={student.lastName}
            required
            error={!!errors.lastName}
            helperText={errors.lastName}
            onChange={handleTextField}
          />
          <CustomTextField
            label="名"
            name="firstName"
            value={student.firstName}
            required
            error={!!errors.firstName}
            helperText={errors.firstName}
            onChange={handleTextField}
          />
          <CustomTextField
            label="ふりがな(姓)"
            name="lastNameKana"
            value={student.lastNameKana ?? ""}
            required
            error={!!errors.lastNameKana}
            helperText={errors.lastNameKana}
            onChange={handleTextField}
          />
          <CustomTextField
            label="ふりがな(名)"
            name="firstNameKana"
            value={student.firstNameKana ?? ""}
            required
            error={!!errors.firstNameKana}
            helperText={errors.firstNameKana}
            onChange={handleTextField}
          />
          <CustomTextField
            label="年齢"
            name="age"
            value={student.age}
            type="number"
            required
            error={!!errors.age}
            helperText={errors.age}
            onChange={handleTextField}
          />
          <CustomPulldown
            label="性別"
            name="gender"
            value={student.gender}
            options={[
              { id: 0, name: "未選択" },
              { id: 1, name: "男" },
              { id: 2, name: "女" },
            ]}
            onChange={(newValue: number) => {
              setStudent((prevState) => ({
                ...prevState,
                gender: newValue,
              }));
            }}
          />
        </Box>
        <Divider />
        <SectionTitle label="住所" sx={{ marginTop: 2 }} />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
            rowGap: 2,
            columnGap: 3,
            marginBottom: 3,
          }}
        >
          <CustomPulldown
            label="都道府県"
            name="pref"
            value={student.pref}
            options={prefList}
            onChange={(newValue: number) => {
              setStudent((prevState) => ({
                ...prevState,
                pref: newValue,
              }));
            }}
          />
          <Box sx={{ display: { xs: "none", sm: "block" } }} />
          <CustomTextField
            label="市区町村"
            name="city"
            value={student.city}
            onChange={handleTextField}
          />
          <CustomTextField
            label="番地"
            name="street"
            value={student.street}
            onChange={handleTextField}
          />
          <CustomTextField
            label="ビル名・部屋番号"
            name="building"
            value={student.building}
            onChange={handleTextField}
          />
        </Box>
        <Divider />
        <SectionTitle label="レッスン情報" sx={{ marginTop: 2 }} />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
            rowGap: 2,
            columnGap: 3,
            marginBottom: 3,
          }}
        >
          <CustomTextField
            label="入学日"
            name="startDate"
            value={student.startDate}
            type="date"
            required
            error={!!errors.startDate}
            helperText={errors.startDate}
            onChange={handleTextField}
          />
          <CustomTextField
            label="カウント開始日"
            name="countStartDate"
            value={student.countStartDate}
            type="date"
            required
            error={!!errors.countStartDate}
            helperText={
              errors.countStartDate ??
              "この日から1年間が年間カウントの対象期間です（入学月を単発扱いにする場合は翌月初を指定）"
            }
            onChange={handleTextField}
          />
          <CustomTextField
            label="年間レッスン回数上限"
            name="maxCount"
            value={student.maxCount}
            type="number"
            required
            error={!!errors.maxCount}
            helperText={errors.maxCount}
            onChange={handleTextField}
          />
          <Box />
          <CustomPulldown
            label="レッスン曜日"
            name="dayOfWeek"
            value={student.dayOfWeek}
            options={weekdayList}
            onChange={(newValue: number) => {
              setStudent((prevState) => ({
                ...prevState,
                dayOfWeek: newValue,
              }));
            }}
          />
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              columnGap: 1,
            }}
          >
            <CustomTextField
              label="レッスン時間(時)"
              name="hour"
              value={student.hour}
              type="number"
              required
              error={!!errors.hour}
              helperText={errors.hour}
              onChange={handleTextField}
            />
            <Typography>：</Typography>
            <CustomTextField
              label="レッスン時間(分)"
              name="minute"
              value={student.minute}
              type="number"
              required
              error={!!errors.minute}
              helperText={errors.minute}
              onChange={handleTextField}
            />
            <Typography>〜</Typography>
          </Box>
        </Box>
        {id !== "0" && contractRange && (
          <Box>
            <SectionTitle label={"今年度の消化レッスン"} />
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                padding: 2,
                backgroundColor: theme.palette.primary.light,
                fontSize: 40,
              }}
            >
              <Box sx={{ fontWeight: "bold" }}>
                {consumed} / {student.maxCount} 回
              </Box>
              <Box component="span" sx={{ fontSize: 20, marginLeft: 1 }}>
                （{contractRange.start.format("YYYY/MM/DD")}〜
                {contractRange.end.subtract(1, "day").format("YYYY/MM/DD")}）
              </Box>
            </Box>
          </Box>
        )}
        <Divider />
        <SectionTitle label="今回分スケジュール" sx={{ marginTop: 2 }} />
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 2,
            marginBottom: 1,
          }}
        >
          <SubBtn
            label={`${
              weekdayList.find((w) => w.id === Number(student.dayOfWeek))
                ?.name ?? ""
            }の予定を今期分まとめて入れる`}
            onClick={fillWeekdaySchedule}
          />
          <CustomCheckbox
            label="単発として登録（年間カウントに含めない）"
            name="singleMode"
            checked={singleMode}
            onChange={(checked) => setSingleMode(checked)}
          />
        </Box>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 2,
            marginBottom: 1,
            fontSize: "0.8rem",
            fontFamily: theme.typography.fontFamily,
            color: "#666",
          }}
        >
          <LegendItem color={theme.palette.primary.main} label="予定" />
          <LegendItem color={theme.palette.secondary.main} label="単発予定" />
          <LegendItem color={theme.palette.primary.light} label="出席" />
          <Box
            component="span"
            sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
          >
            <Box
              component="span"
              sx={{
                width: 14,
                height: 14,
                borderRadius: "50%",
                border: `1px dotted ${theme.palette.primary.main}`,
              }}
            />
            欠席
          </Box>
        </Box>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <DateCalendar
            value={selectedDate}
            onChange={(newValue) => setSelectedDate(newValue)}
            slots={{ day: (dayProps) => <CustomDay {...dayProps} /> }}
            sx={{ margin: 0 }}
          />
        </LocalizationProvider>
        <Divider />
        <SectionTitle label="ステータス" sx={{ marginTop: 2 }} />
        <Box sx={{ marginBottom: 1 }}>
          <CustomCheckbox
            label="退会済み"
            name="isWithdrawn"
            checked={!!student.isWithdrawn}
            onChange={(checked) =>
              setStudent((prev) => ({ ...prev, isWithdrawn: checked }))
            }
          />
          <Typography
            sx={{
              fontSize: "0.8rem",
              color: "#888",
              fontFamily: theme.typography.fontFamily,
              marginLeft: "32px",
            }}
          >
            チェックすると本日の生徒一覧・名簿印刷から除外されます。
          </Typography>
        </Box>
      </Panel>
      <Box
        sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <MainBtn label="保存" sx={{ width: 160 }} onClick={registData} />
      </Box>
      <Notice
        open={snackbarOpen}
        message={noticeMessage}
        onClose={() => setSnackbarOpen(false)}
      />
    </Box>
  );
}
