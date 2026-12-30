"use client";

import Panel from "@/components/panel";
import {
  Box,
  Link,
  Stack,
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  Chip,
  Button,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { db } from "@/firebase";
import { useEffect, useState, useMemo, useCallback } from "react";
import { collection, onSnapshot, doc, updateDoc } from "firebase/firestore";
import dayjs, { Dayjs } from "dayjs";
import { CardTitle } from "@/components/title";
import { MainBtn } from "@/components/button";
import { theme } from "@/library/theme";
import NextLink from "next/link";
import { LoadingBlock } from "@/components/loading";
import { useAuth } from "@/app/context/auth-context";
import CustomTableCell from "@/components/table-cell";
import { Notice } from "@/components/notice";
import { useConfirm } from "@/components/confirm-dialog";
import {
  countConsumed,
  getContractYearRange,
  toLesson,
  type Lesson,
  type LessonStatus,
} from "@/utils/lesson";

interface StudentInfo {
  id: string;
  lastName: string;
  firstName: string;
  countStartDate: Dayjs | null;
  maxCount: number;
  isWithdrawn: boolean;
  managesLessons: boolean;
}

export default function Home() {
  const { user } = useAuth();

  const [students, setStudents] = useState<StudentInfo[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  // データが届くまでは「ありません」と出さずに読み込み中を出す
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [lessonsLoaded, setLessonsLoaded] = useState(false);
  const confirm = useConfirm();
  const [saveFailed, setSaveFailed] = useState(false); //出欠の保存に失敗したことを知らせる
  // スマホでは表が横にはみ出して出欠ボタンが隠れるので、1レッスン1枚のカードで並べる
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      collection(db, "users", user.uid, "students"),
      (snap) => {
        setStudents(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              lastName: data.lastName ?? "",
              firstName: data.firstName ?? "",
              countStartDate: data.countStartDate
                ? dayjs(data.countStartDate.toDate())
                : data.startDate
                  ? dayjs(data.startDate.toDate())
                  : null,
              maxCount: Number(data.maxCount ?? 0),
              isWithdrawn: data.isWithdrawn ?? false,
              managesLessons: data.managesLessons ?? true,
            };
          }),
        );
        setStudentsLoaded(true);
      },
    );
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      collection(db, "users", user.uid, "lessons"),
      (snap) => {
        setLessons(snap.docs.map((d) => toLesson(d.id, d.data())));
        setLessonsLoaded(true);
      },
    );
    return () => unsub();
  }, [user]);

  const studentMap = useMemo(() => {
    const m = new Map<string, StudentInfo>();
    students.forEach((s) => m.set(s.id, s));
    return m;
  }, [students]);

  // 生徒ごとの現契約年の消化数
  const consumedMap = useMemo(() => {
    const m = new Map<string, number>();
    students.forEach((s) => {
      if (!s.countStartDate) {
        m.set(s.id, 0);
        return;
      }
      const range = getContractYearRange(s.countStartDate);
      const own = lessons.filter((l) => l.studentId === s.id);
      m.set(s.id, countConsumed(own, range));
    });
    return m;
  }, [students, lessons]);

  // 退会しておらず、レッスン回数を管理する生徒のレッスンのみ対象
  const activeLessons = useMemo(() => {
    return lessons
      .filter((l) => {
        const s = studentMap.get(l.studentId);
        return s && !s.isWithdrawn && s.managesLessons;
      })
      .sort((a, b) => a.date.valueOf() - b.date.valueOf());
  }, [lessons, studentMap]);

  const todayLessons = useMemo(() => {
    const start = dayjs().startOf("day");
    const end = dayjs().endOf("day");
    return activeLessons.filter(
      (l) => !l.date.isBefore(start) && !l.date.isAfter(end),
    );
  }, [activeLessons]);

  const forgottenLessons = useMemo(() => {
    const start = dayjs().startOf("day");
    return activeLessons.filter(
      (l) => l.status === "scheduled" && l.date.isBefore(start),
    );
  }, [activeLessons]);

  const updateStatus = useCallback(
    async (lessonId: string, status: LessonStatus, confirmMessage?: string) => {
      if (!user) return;
      if (
        confirmMessage &&
        !(await confirm({ title: confirmMessage, confirmLabel: "取り消す" }))
      )
        return;
      try {
        await updateDoc(doc(db, "users", user.uid, "lessons", lessonId), {
          status,
        });
      } catch {
        setSaveFailed(true);
      }
    },
    [user, confirm],
  );

  // 出欠ボタン（つけ済みなら状態と取り消し）。表の行とスマホのカードで共通に使う
  const renderAction = useCallback(
    (lesson: Lesson) => {
      if (lesson.status === "attended" || lesson.status === "absent") {
        const isAttended = lesson.status === "attended";
        const label = isAttended ? "出席" : "欠席";
        // 結果（札）を主役にし、取り消しは押せることだけ分かる控えめな文字にする
        return (
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            justifyContent="center"
          >
            <Chip
              label={label}
              icon={isAttended ? <CheckIcon /> : undefined}
              sx={{
                fontWeight: 700,
                fontFamily: theme.typography.fontFamily,
                backgroundColor: isAttended
                  ? theme.palette.primary.main
                  : theme.palette.primary.light,
                color: isAttended
                  ? theme.palette.primary.contrastText
                  : theme.palette.text.primary,
                "& .MuiChip-icon": { color: "inherit" },
              }}
            />
            <Button
              variant="text"
              size="small"
              onClick={() =>
                updateStatus(
                  lesson.id,
                  "scheduled",
                  `${label}登録を取り消します。よろしいですか？`,
                )
              }
              sx={{
                minWidth: 0,
                color: theme.palette.text.secondary,
                fontFamily: theme.typography.fontFamily,
                fontSize: "0.8rem",
                textDecoration: "underline",
                textUnderlineOffset: "3px",
              }}
            >
              取り消す
            </Button>
          </Stack>
        );
      }

      return (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          justifyContent="center"
        >
          <MainBtn
            label="出席"
            onClick={() => updateStatus(lesson.id, "attended")}
          />
          <MainBtn
            label="欠席"
            onClick={() => updateStatus(lesson.id, "absent")}
          />
        </Stack>
      );
    },
    [updateStatus],
  );

  const LessonRow = useCallback(
    ({
      lesson,
      showFullDateTime,
    }: {
      lesson: Lesson;
      showFullDateTime: boolean;
    }) => {
      const student = studentMap.get(lesson.studentId);
      if (!student) return null;

      const consumed = consumedMap.get(lesson.studentId) ?? 0;
      const isOverCap = consumed >= student.maxCount;

      const timeLabel = showFullDateTime
        ? lesson.date.format("YYYY/MM/DD HH:mm")
        : lesson.date.format("HH:mm");

      return (
        <TableRow
          sx={{
            backgroundColor: isOverCap
              ? theme.palette.secondary.light
              : undefined,
          }}
        >
          <CustomTableCell>{timeLabel}</CustomTableCell>
          <CustomTableCell>
            <Link
              component={NextLink}
              href={`/student/${student.id}`}
              sx={{ color: theme.palette.secondary.dark, fontWeight: "bold" }}
            >
              {`${student.lastName} ${student.firstName}`}
            </Link>
          </CustomTableCell>
          <CustomTableCell>{renderAction(lesson)}</CustomTableCell>
          <CustomTableCell>
            <Box
              component="span"
              sx={{
                color: isOverCap ? theme.palette.primary.dark : "inherit",
                fontWeight: isOverCap ? 700 : 400,
              }}
            >
              {`${consumed} / ${student.maxCount}`}
              {isOverCap && "（上限到達）"}
            </Box>
          </CustomTableCell>
        </TableRow>
      );
    },
    [studentMap, consumedMap, renderAction],
  );

  // スマホ用：1レッスン1枚。上に日時と名前、右に回数、下に出欠ボタン
  const LessonCard = useCallback(
    ({
      lesson,
      showFullDateTime,
    }: {
      lesson: Lesson;
      showFullDateTime: boolean;
    }) => {
      const student = studentMap.get(lesson.studentId);
      if (!student) return null;

      const consumed = consumedMap.get(lesson.studentId) ?? 0;
      const isOverCap = consumed >= student.maxCount;

      const timeLabel = showFullDateTime
        ? lesson.date.format("M/D HH:mm")
        : lesson.date.format("HH:mm");

      return (
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            padding: 2,
            borderRadius: 2,
            border: `1px solid ${theme.palette.primary.light}`,
            backgroundColor: isOverCap
              ? theme.palette.secondary.light
              : undefined,
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 1,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.5 }}>
              <Typography sx={{ fontWeight: 700 }}>{timeLabel}</Typography>
              <Link
                component={NextLink}
                href={`/student/${student.id}`}
                sx={{ color: theme.palette.secondary.dark, fontWeight: "bold" }}
              >
                {`${student.lastName} ${student.firstName}`}
              </Link>
            </Box>
            <Typography
              sx={{
                fontSize: "0.85rem",
                whiteSpace: "nowrap",
                color: isOverCap
                  ? theme.palette.primary.dark
                  : theme.palette.text.secondary,
                fontWeight: isOverCap ? 700 : 400,
              }}
            >
              {`${consumed} / ${student.maxCount}回`}
              {isOverCap && "（上限）"}
            </Typography>
          </Box>
          {renderAction(lesson)}
        </Box>
      );
    },
    [studentMap, consumedMap, renderAction],
  );

  const LessonTable = useCallback(
    ({
      rows,
      showFullDateTime = false,
      timeColumnLabel = "時間",
    }: {
      rows: Lesson[];
      showFullDateTime?: boolean;
      timeColumnLabel?: string;
    }) =>
      isMobile ? (
        <Box sx={{ display: "grid", gap: 1.5 }}>
          {rows.map((lesson) => (
            <LessonCard
              key={lesson.id}
              lesson={lesson}
              showFullDateTime={showFullDateTime}
            />
          ))}
        </Box>
      ) : (
        <TableContainer sx={{ width: "100%", overflowX: "auto" }}>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow>
                <CustomTableCell>{timeColumnLabel}</CustomTableCell>
                <CustomTableCell>名前</CustomTableCell>
                <CustomTableCell>出席登録</CustomTableCell>
                <CustomTableCell>消化レッスン回数</CustomTableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((lesson) => (
                <LessonRow
                  key={lesson.id}
                  lesson={lesson}
                  showFullDateTime={showFullDateTime}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ),
    [LessonRow, LessonCard, isMobile],
  );

  return (
    <Box sx={{ width: "100%" }}>
      {/* つけ忘れがあっても今日の出欠をつけられるよう、つけ忘れを上、今日を下に両方出す */}
      {forgottenLessons.length > 0 && (
        <Panel sx={{ display: "grid" }}>
          <CardTitle label="出席登録忘れ" />
          <Typography sx={{ mb: 2 }}>
            以下のレッスンの出欠登録を行ってください。
          </Typography>
          <LessonTable
            rows={forgottenLessons}
            showFullDateTime={true}
            timeColumnLabel="対象日時"
          />
        </Panel>
      )}
      <Panel sx={{ display: "grid" }}>
        <CardTitle label="本日のレッスン" />
        {!studentsLoaded || !lessonsLoaded ? (
          <LoadingBlock />
        ) : todayLessons.length === 0 ? (
          <Typography
            sx={{
              textAlign: "center",
              color: "#888",
              py: 3,
              fontFamily: theme.typography.fontFamily,
            }}
          >
            本日のレッスンはありません
          </Typography>
        ) : (
          <LessonTable rows={todayLessons} timeColumnLabel="時間" />
        )}
      </Panel>
      <Notice
        open={saveFailed}
        message="出欠を保存できませんでした。通信を確かめて、もう一度押してください"
        severity="error"
        onClose={() => setSaveFailed(false)}
      />
    </Box>
  );
}
