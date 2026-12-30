"use client";

import Panel from "@/components/panel";
import { LoadingBlock } from "@/components/loading";
import {
  Box,
  Divider,
  FormControlLabel,
  Switch,
  Typography,
} from "@mui/material";
import { db } from "@/firebase";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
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
  updateDoc,
  deleteDoc,
  addDoc,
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
import { jaJP } from "@mui/x-date-pickers/locales";
import "dayjs/locale/ja";
import { MainBtn, SubBtn } from "@/components/button";
import { PageActions } from "@/components/page-actions";
import { theme } from "@/library/theme";
import {
  CustomCheckbox,
  CustomPulldown,
  CustomTextField,
} from "@/components/input";
import { Notice } from "@/components/notice";
import { LessonEditDialog } from "@/components/lesson-edit-dialog";
import { prefList, weekdayList } from "@/library/fixed-data";
import { GRADES } from "@/utils/grade";
import { useAuth } from "@/app/context/auth-context";
import {
  COUNTED_STATUSES,
  countConsumed,
  getContractYearRange,
  listWeekdayDates,
  toLesson,
  type Lesson,
  type LessonStatus,
} from "@/utils/lesson";
import { setLeaveGuard } from "@/utils/leave-guard";
import { useConfirm } from "@/components/confirm-dialog";
import { getCurrentTermEndDate } from "@/utils/calendar";

const DATE_INPUT_FORMAT = "YYYY-MM-DD";
const LEAVE_MESSAGE =
  "保存していない変更があります。保存せずにこの画面を離れますか？";

// カレンダーの日付の見た目。色はレッスンの種類（通常＝紺／単発＝オレンジ）、
// 輪だけか塗りつぶしかは状態（輪＝これからの予定／塗り＝出席）で分ける。欠席は丸と同じ大きさの ×
type DayMark = "scheduled" | "attended" | "absent";

interface DayMarkStyle {
  backgroundColor: string;
  color: string;
  border: string;
  // 欠席の × だけが持つ
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backgroundRepeat?: string;
}

// 丸と同じ大きさの × を、斜めの線2本の背景画像で描く（数字はその上に出る）
function crossMark(color: string) {
  const line = (angle: string) =>
    `linear-gradient(${angle}, transparent calc(50% - 1.75px), ${color} calc(50% - 1.75px), ${color} calc(50% + 1.75px), transparent calc(50% + 1.75px))`;
  return {
    backgroundImage: `${line("45deg")}, ${line("-45deg")}`,
    // 丸の内側に収まるよう、四隅まで伸ばさず少し縮める
    backgroundSize: "72% 72%",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
  };
}

function getDayMarkStyle(mark: DayMark, countable: boolean): DayMarkStyle {
  const kindColor = countable
    ? theme.palette.primary.main
    : theme.palette.warning.main;
  if (mark === "scheduled") {
    return {
      backgroundColor: theme.palette.background.paper,
      color: countable
        ? theme.palette.primary.main
        : theme.palette.warning.dark,
      border: `2px solid ${kindColor}`,
    };
  }
  if (mark === "attended") {
    return {
      backgroundColor: kindColor,
      color: countable ? "#fff" : theme.palette.text.primary,
      border: `2px solid ${kindColor}`,
    };
  }
  return {
    backgroundColor: "transparent",
    color: theme.palette.text.primary,
    border: "2px solid transparent",
    ...crossMark(kindColor),
  };
}

function LegendItem({
  mark,
  countable,
  label,
}: {
  mark: DayMark;
  countable: boolean;
  label: string;
}) {
  return (
    <Box
      component="span"
      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
    >
      <Box
        component="span"
        sx={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          boxSizing: "border-box",
          ...getDayMarkStyle(mark, countable),
        }}
      />
      {label}
    </Box>
  );
}

const GRADE_OPTIONS = ["未選択", ...GRADES].map((name, id) => ({ id, name }));

export default function StudentId() {
  const { user } = useAuth();
  const params = useParams();
  const id = params["id"] as string;
  const router = useRouter();
  // 日付入力欄の値は端末の時刻帯（日本時間）の日付にする。toISOString は UTC になり1日ずれるため使わない
  const defaultDate = dayjs().format(DATE_INPUT_FORMAT);
  const emptyStudent: DocumentData = {
    lastName: "",
    firstName: "",
    lastNameKana: "",
    firstNameKana: "",
    grade: "",
    managesLessons: true,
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
  };
  const [student, setStudent] = useState<DocumentData>(emptyStudent);
  const [savedStudent, setSavedStudent] = useState<DocumentData>(emptyStudent); //最後に読み込んだ（保存済みの）入力内容。変更があるかを見るために持つ
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null); //カレンダーで選択した値
  const [lessons, setLessons] = useState<Lesson[]>([]); //この生徒の既存レッスン
  const [scheduledDraft, setScheduledDraft] = useState<
    { date: Dayjs; countable: boolean }[]
  >([]); //編集中の予定日（countable=false は単発）
  const [singleMode, setSingleMode] = useState(false); //カレンダー登録モード（true=単発）
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState("");
  const [noticeSeverity, setNoticeSeverity] = useState<"success" | "error">(
    "success"
  );
  const [saving, setSaving] = useState(false); //保存中（二度押しを防ぐ）
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null); //修正の小窓で開いているレッスン
  const [isNotFound, setIsNotFound] = useState(false);
  // 保存済みの生徒が届くまでは、空の入力欄ではなく読み込み中を出す（新規登録はすぐ入力できる）
  const [studentLoaded, setStudentLoaded] = useState(id === "0");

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
      const loadedStudent: DocumentData = {
        lastName: data.lastName ?? "",
        firstName: data.firstName ?? "",
        lastNameKana: data.lastNameKana ?? "",
        firstNameKana: data.firstNameKana ?? "",
        grade: data.grade ?? "",
        // この項目ができる前に登録した生徒は、レッスン回数を管理する生徒として扱う
        managesLessons: data.managesLessons ?? true,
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
      };
      setStudent(loadedStudent);
      setSavedStudent(loadedStudent);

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
      setStudentLoaded(true);
    };
    fetchStudent();
    // defaultDate は描画毎の値なので依存に含めない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id]);

  // 保存していない変更（入力欄、または予定の下書き）があるか
  const hasUnsavedChanges = useMemo(() => {
    if (JSON.stringify(student) !== JSON.stringify(savedStudent)) return true;
    const savedScheduled = lessons.filter((l) => l.status === "scheduled");
    if (savedScheduled.length !== scheduledDraft.length) return true;
    return scheduledDraft.some((draft) => {
      const saved = savedScheduled.find((l) =>
        l.date.isSame(draft.date, "day")
      );
      return !saved || saved.countable !== draft.countable;
    });
  }, [student, savedStudent, lessons, scheduledDraft]);

  const confirm = useConfirm();
  // 戻るボタンの受け口は一度だけ登録するので、確認の関数は ref から呼ぶ
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const hasUnsavedRef = useRef(false);
  hasUnsavedRef.current = hasUnsavedChanges;
  const isLeavingRef = useRef(false); //確認を済ませて画面を離れている途中
  const historyGuardPushedRef = useRef(false); //戻るボタン用の目印を履歴に積んだか

  // 変更があるあいだは、再読み込み・タブを閉じる・メニューでの移動の前に確かめる
  useEffect(() => {
    setLeaveGuard(hasUnsavedChanges ? LEAVE_MESSAGE : null);
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isLeavingRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    // ブラウザの戻るボタンは止められないので、同じ画面の目印を1つ積み、戻ったときに確かめる
    if (!historyGuardPushedRef.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      historyGuardPushedRef.current = true;
    }
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const handlePopState = async () => {
      if (!historyGuardPushedRef.current || isLeavingRef.current) return;
      // 目印のぶん戻っただけ。変更がなければ、もう1つ戻って前の画面へ移る
      if (!hasUnsavedRef.current) {
        isLeavingRef.current = true;
        window.history.back();
        return;
      }
      // 答えを待つあいだもこの画面にとどまるよう、目印を積み直してから確かめる
      window.history.pushState(window.history.state, "", window.location.href);
      const confirmed = await confirmRef.current({
        title: LEAVE_MESSAGE,
        confirmLabel: "離れる",
        cancelLabel: "とどまる",
      });
      if (confirmed) {
        isLeavingRef.current = true;
        // 積み直した目印と、もとの目印のぶんを合わせて戻る
        window.history.go(-2);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      setLeaveGuard(null);
    };
  }, []);

  const showNotice = (
    message: string,
    severity: "success" | "error" = "success"
  ) => {
    setNoticeMessage(message);
    setNoticeSeverity(severity);
    setSnackbarOpen(true);
  };

  const SAVE_FAILED_MESSAGE =
    "保存できませんでした。通信を確かめて、もう一度押してください";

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

    if (!student.grade) e.grade = "学年を選んでください";

    // レッスン回数を管理しない生徒は、レッスン情報を入力しなくてよい
    if (!student.managesLessons) return e;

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
    // 出欠済みの日と、出欠をつけ忘れた過去の日は、押すと修正の小窓を開く
    const lessonOnDay = lessons.find((l) => l.date.isSame(day, "day"));
    if (
      lessonOnDay &&
      (COUNTED_STATUSES.includes(lessonOnDay.status) ||
        day.isBefore(startOfToday, "day"))
    ) {
      setEditingLesson(lessonOnDay);
      return;
    }
    if (day.isBefore(startOfToday, "day")) {
      // 記録のない過去の日は、新しく記録する形で小窓を開く（生徒を保存する前は記録先がないので開かない）
      if (id === "0") return;
      setEditingLesson({
        id: "",
        studentId: id,
        date: day
          .startOf("day")
          .hour(Number(student.hour) || 0)
          .minute(Number(student.minute) || 0),
        status: "attended",
        countable: !singleMode,
      });
      return;
    }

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
          (l) =>
            COUNTED_STATUSES.includes(l.status) && l.date.isSame(day, "day")
        )
    );
    setScheduledDraft((prev) => [
      ...prev,
      ...candidates.map((day) => ({ date: day, countable: !singleMode })),
    ]);
    showNotice(
      candidates.length > 0
        ? `${candidates.length}日分を予定に入れました（${termEnd.format("M/D")}まで）。保存すると確定します`
        : "新しく入れる日はありませんでした"
    );
  };

  // 修正の小窓で直した内容をその場で記録に反映し、画面の状態もそろえる。保存できたかを返す
  const saveLessonEdit = async (
    status: LessonStatus,
    countable: boolean
  ): Promise<boolean> => {
    if (!user || !editingLesson) return false;
    const target = editingLesson;
    try {
      if (target.id === "") {
        const created = await addDoc(
          collection(db, "users", user.uid, "lessons"),
          {
            studentId: target.studentId,
            date: Timestamp.fromDate(target.date.toDate()),
            status,
            countable,
          }
        );
        setLessons((prev) => [
          ...prev,
          { ...target, id: created.id, status, countable },
        ]);
        showNotice("レッスンを記録しました");
        return true;
      }
      await updateDoc(doc(db, "users", user.uid, "lessons", target.id), {
        status,
        countable,
      });
    } catch {
      showNotice(SAVE_FAILED_MESSAGE, "error");
      return false;
    }
    setLessons((prev) =>
      prev.map((lesson) =>
        lesson.id === target.id ? { ...lesson, status, countable } : lesson
      )
    );
    // 予定（下書き）は「まだつけていない」レッスンだけを持つ。保存ボタンで消されたり二重に作られたりしないようにそろえる
    setScheduledDraft((prev) => {
      const others = prev.filter((d) => !d.date.isSame(target.date, "day"));
      return status === "scheduled"
        ? [...others, { date: target.date, countable }]
        : others;
    });
    showNotice("レッスンの記録を直しました");
    return true;
  };

  const deleteLesson = async (): Promise<boolean> => {
    if (!user || !editingLesson) return false;
    const target = editingLesson;
    try {
      await deleteDoc(doc(db, "users", user.uid, "lessons", target.id));
    } catch {
      showNotice(SAVE_FAILED_MESSAGE, "error");
      return false;
    }
    setLessons((prev) => prev.filter((lesson) => lesson.id !== target.id));
    setScheduledDraft((prev) =>
      prev.filter((d) => !d.date.isSame(target.date, "day"))
    );
    showNotice("レッスンを削除しました");
    return true;
  };

  //スケジュール・出欠をハイライト
  const CustomDay = (props: { day: Dayjs }) => {
    const { day, ...other } = props;

    const draftEntry = scheduledDraft.find((d) => d.date.isSame(day, "day"));
    const attendedLesson = lessons.find(
      (l) => l.status === "attended" && l.date.isSame(day, "day")
    );
    const absentLesson = lessons.find(
      (l) => l.status === "absent" && l.date.isSame(day, "day")
    );
    // 出欠済みを優先し、なければ予定（下書き）を見る
    const markLesson = attendedLesson ?? absentLesson;
    const markStyle = markLesson
      ? getDayMarkStyle(
          markLesson.status === "attended" ? "attended" : "absent",
          markLesson.countable
        )
      : draftEntry
        ? getDayMarkStyle("scheduled", draftEntry.countable)
        : null;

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
          borderRadius: "50%",
          boxSizing: "border-box",
          // MUI の選択中・ホバーの色より優先させるため !important を付ける
          backgroundColor: `${
            markStyle?.backgroundColor ?? "transparent"
          } !important`,
          color: `${markStyle?.color ?? theme.palette.text.primary} !important`,
          border: markStyle ? `${markStyle.border} !important` : undefined,
          // 欠席の ×
          backgroundImage: markStyle?.backgroundImage,
          backgroundSize: markStyle?.backgroundSize,
          backgroundPosition: markStyle?.backgroundPosition,
          backgroundRepeat: markStyle?.backgroundRepeat,
          // MUI は今日を輪で囲むが、予定の輪と見分けがつかないので、今日は下線と青の文字で表す
          "&.MuiPickersDay-today": {
            borderColor: markStyle ? undefined : "transparent !important",
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            color: markStyle
              ? undefined
              : `${theme.palette.secondary.dark} !important`,
          },
        }}
        onClick={() => handleCalendar(day)}
      />
    );
  };

  const registData = async () => {
    if (!user || saving) return;

    const validationErrors = validate();
    const errorFields = Object.keys(validationErrors);
    if (errorFields.length > 0) {
      setErrors(validationErrors);
      // 誤りの表示は上の欄に出るので、最初の誤りの欄まで動かして気づけるようにする
      const firstErrorInput = document.querySelector<HTMLInputElement>(
        `input[name="${errorFields[0]}"]`
      );
      firstErrorInput?.scrollIntoView({ behavior: "smooth", block: "center" });
      firstErrorInput?.focus({ preventScroll: true });
      showNotice(`入力に誤りがあります（${errorFields.length}件）`, "error");
      return;
    }

    // 退会済みに切り替えて保存するときは、うっかりチェックしていないか確かめる
    if (student.isWithdrawn && !savedStudent.isWithdrawn) {
      const confirmed = await confirm({
        title: `${student.lastName} ${student.firstName}さんを退会済みにしますか？`,
        message:
          "本日のレッスン・名簿印刷から外れます。あとでチェックを外せば戻せます。",
        confirmLabel: "退会済みにする",
        danger: true,
      });
      if (!confirmed) return;
    }

    const basicData = {
      lastName: student.lastName,
      firstName: student.firstName,
      lastNameKana: student.lastNameKana,
      firstNameKana: student.firstNameKana,
      grade: student.grade,
      gender: student.gender,
      pref: student.pref,
      city: student.city,
      street: student.street,
      building: student.building,
      isWithdrawn: student.isWithdrawn,
      managesLessons: student.managesLessons,
    };
    // レッスン回数を管理しないときは書き込まず、前に保存した内容をそのまま残す
    const lessonData = student.managesLessons && {
      dayOfWeek: student.dayOfWeek,
      hour: student.hour,
      minute: student.minute,
      maxCount: student.maxCount,
      startDate: Timestamp.fromDate(
        dayjs(student.startDate).startOf("day").toDate()
      ),
      countStartDate: Timestamp.fromDate(
        dayjs(student.countStartDate).startOf("day").toDate()
      ),
    };
    const studentData = { ...basicData, ...lessonData };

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
    // レッスン回数を管理しないときは予定に触らない（画面に出ていない変更を保存しない）
    const draftToSave = student.managesLessons
      ? scheduledDraft
      : existingScheduled;

    const toCreate = draftToSave.filter(
      (d) => !existingScheduled.some((l) => l.date.isSame(d.date, "day"))
    );
    const toDelete = existingScheduled.filter(
      (l) => !draftToSave.some((d) => d.date.isSame(l.date, "day"))
    );
    // 日付は同じだが単発フラグが変わったもの、または今日以降でレッスン時間が変わったもの
    const startOfToday = dayjs().startOf("day");
    const withLessonTime = (date: Dayjs) =>
      date.startOf("day").hour(hourNum).minute(minuteNum).second(0);
    const isTimeChanged = (l: Lesson) =>
      student.managesLessons &&
      !l.date.isBefore(startOfToday) &&
      !l.date.isSame(withLessonTime(l.date), "minute");
    const toUpdate = existingScheduled.filter((l) => {
      const d = draftToSave.find((d) => d.date.isSame(l.date, "day"));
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
      const d = draftToSave.find((d) => d.date.isSame(l.date, "day"));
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

    setSaving(true);
    try {
      await batch.commit();
    } catch {
      showNotice(SAVE_FAILED_MESSAGE, "error");
      setSaving(false);
      return;
    }

    // 保存できたら画面を離れるまで押せないままにして、二重に作られないようにする
    showNotice("保存しました");
    isLeavingRef.current = true;
    setLeaveGuard(null);
    // 戻るボタン用の目印を積んでいたら、そのぶんも合わせて戻る
    setTimeout(() => {
      if (historyGuardPushedRef.current) {
        window.history.go(-2);
      } else {
        router.back();
      }
    }, 1500);
  };

  if (isNotFound) {
    notFound();
  }

  const contractRange =
    student.countStartDate && dayjs(student.countStartDate).isValid()
      ? getContractYearRange(dayjs(student.countStartDate))
      : null;
  const consumed = contractRange ? countConsumed(lessons, contractRange) : 0;

  if (!studentLoaded) {
    return (
      <Box sx={{ width: "100%" }}>
        <Panel>
          <CardTitle label="生徒情報" />
          <LoadingBlock />
        </Panel>
      </Box>
    );
  }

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
          <CustomPulldown
            label="学年"
            name="grade"
            value={GRADES.indexOf(student.grade) + 1}
            options={GRADE_OPTIONS}
            required
            error={!!errors.grade}
            helperText={errors.grade}
            onChange={(newValue: number) => {
              setStudent((prevState) => ({
                ...prevState,
                grade: GRADES[newValue - 1] ?? "",
              }));
              setErrors((prev) => {
                const next = { ...prev };
                delete next.grade;
                return next;
              });
            }}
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
        <Box sx={{ marginBottom: 2 }}>
          <FormControlLabel
            control={
              <Switch
                name="managesLessons"
                checked={!!student.managesLessons}
                onChange={(e) => {
                  const { checked } = e.target;
                  setStudent((prev) => ({ ...prev, managesLessons: checked }));
                }}
              />
            }
            label="レッスン回数を管理する"
            sx={{ fontFamily: theme.typography.fontFamily }}
          />
        </Box>
        {student.managesLessons && (
          <>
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
                    flexWrap: "wrap",
                    alignItems: "baseline",
                    columnGap: 1,
                    padding: 2,
                    marginBottom: 3,
                    borderRadius: 2,
                    backgroundColor: theme.palette.primary.light,
                    fontSize: { xs: 28, sm: 40 },
                  }}
                >
                  <Box sx={{ fontWeight: "bold", whiteSpace: "nowrap" }}>
                    {consumed} / {student.maxCount} 回
                  </Box>
                  <Box
                    component="span"
                    sx={{ fontSize: { xs: 14, sm: 20 }, whiteSpace: "nowrap" }}
                  >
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
                marginBottom: 3,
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
              <LegendItem mark="scheduled" countable label="予定" />
              <LegendItem mark="scheduled" countable={false} label="単発予定" />
              <LegendItem mark="attended" countable label="出席" />
              <LegendItem mark="attended" countable={false} label="単発で出席" />
              <LegendItem mark="absent" countable label="欠席" />
              <LegendItem mark="absent" countable={false} label="単発で欠席" />
            </Box>
            {/* 見出しを「2026年12月」、曜日を「日 月 火…」と日本語で出す */}
            <LocalizationProvider
              dateAdapter={AdapterDayjs}
              adapterLocale="ja"
              localeText={
                jaJP.components.MuiLocalizationProvider.defaultProps.localeText
              }
            >
              <DateCalendar
                value={selectedDate}
                onChange={(newValue) => setSelectedDate(newValue)}
                slots={{ day: (dayProps) => <CustomDay {...dayProps} /> }}
                slotProps={{ calendarHeader: { format: "YYYY年M月" } }}
                // スマホでは決まった幅（320px）だと枠からはみ出して右に寄るので、枠いっぱいにして中央に置く
                sx={{ margin: 0, width: "100%", maxWidth: 320 }}
              />
            </LocalizationProvider>
          </>
        )}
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
      <PageActions>
        {hasUnsavedChanges && !saving && (
          <Typography
            sx={{
              color: theme.palette.secondary.dark,
              fontWeight: 700,
              fontSize: "0.9rem",
            }}
          >
            保存していない変更があります
          </Typography>
        )}
        <MainBtn
          label={saving ? "保存中..." : "保存"}
          disabled={saving}
          sx={{ width: 160 }}
          onClick={registData}
        />
      </PageActions>
      <LessonEditDialog
        lesson={editingLesson}
        onClose={() => setEditingLesson(null)}
        onSave={saveLessonEdit}
        onDelete={deleteLesson}
      />
      <Notice
        open={snackbarOpen}
        message={noticeMessage}
        severity={noticeSeverity}
        onClose={() => setSnackbarOpen(false)}
      />
    </Box>
  );
}
