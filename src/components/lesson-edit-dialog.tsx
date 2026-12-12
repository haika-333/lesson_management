"use client";

import { ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { AppDialog } from "@/components/app-dialog";
import { useConfirm } from "@/components/confirm-dialog";
import { CustomCheckbox } from "@/components/input";
import { theme } from "@/library/theme";
import { weekdayList } from "@/library/fixed-data";
import type { Lesson, LessonStatus } from "@/utils/lesson";

// 小窓で選べるもの。出欠の状態に加えて「削除」も同じ並びで選ぶ
type EditChoice = LessonStatus | "delete";

const CHOICES: { value: EditChoice; label: string }[] = [
  { value: "attended", label: "出席" },
  { value: "absent", label: "欠席" },
  { value: "scheduled", label: "予定に戻す" },
  { value: "delete", label: "削除" },
];

// 新しく記録するときは、出席か欠席だけを選べる
const NEW_RECORD_CHOICES = CHOICES.filter(
  (choice) => choice.value === "attended" || choice.value === "absent",
);

interface LessonEditDialogProps {
  // null のときは閉じている。id が空のレッスンは、まだ記録のない日に新しく記録する形で開く
  lesson: Lesson | null;
  onClose: () => void;
  // 保存・削除できたら true を返す。false のときは小窓を開いたままにする（失敗の知らせは呼び出し側が出す）
  onSave: (status: LessonStatus, countable: boolean) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

function formatLessonTitle(lesson: Lesson): string {
  const weekday = weekdayList[lesson.date.day()].name;
  return `${lesson.date.format("YYYY/MM/DD")}（${weekday}）${lesson.date.format(
    "HH:mm",
  )} のレッスン`;
}

// 過去のレッスン1件の出欠・単発かどうかを直す、または削除する小窓。
// 記録のない日なら新しく記録する形で開く。保存すると、その場で記録に反映する
export function LessonEditDialog({
  lesson,
  onClose,
  onSave,
  onDelete,
}: LessonEditDialogProps) {
  const [choice, setChoice] = useState<EditChoice>("attended");
  const [countable, setCountable] = useState(true);
  const [saving, setSaving] = useState(false);
  const confirm = useConfirm();
  // 閉じるアニメーションの間もタイトルが消えないよう、最後に開いたレッスンを覚えておく
  const [shownLesson, setShownLesson] = useState<Lesson | null>(null);

  // 開くたびに、そのレッスンの今の値から始める
  useEffect(() => {
    if (!lesson) return;
    setShownLesson(lesson);
    setChoice(lesson.status);
    setCountable(lesson.countable);
  }, [lesson]);

  const isNew = shownLesson?.id === "";
  const choices = isNew ? NEW_RECORD_CHOICES : CHOICES;

  const handleSave = async () => {
    if (!shownLesson) return;
    if (choice === "delete") {
      const confirmed = await confirm({
        title: `${shownLesson.date.format("M/D")} のレッスンを記録から削除しますか？`,
        message: "削除すると元に戻せません。",
        confirmLabel: "削除する",
        danger: true,
      });
      if (!confirmed) return;
    }
    setSaving(true);
    try {
      const succeeded =
        choice === "delete"
          ? await onDelete()
          : await onSave(choice, countable);
      if (succeeded) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      open={!!lesson}
      title={
        shownLesson
          ? `${formatLessonTitle(shownLesson)}${isNew ? "を記録" : ""}`
          : ""
      }
      onPrimary={handleSave}
      onClose={onClose}
      busy={saving}
    >
      <ToggleButtonGroup
        value={choice}
        exclusive
        onChange={(_, value: EditChoice | null) => value && setChoice(value)}
        sx={{
          display: "grid",
          // スマホでは2列、広い画面では横一列
          gridTemplateColumns: {
            xs: "repeat(2, 1fr)",
            sm: `repeat(${choices.length}, 1fr)`,
          },
          gap: 1,
          // グループの角丸・境界線の詰めを外して、ボタンを1つずつ独立させる
          "& .MuiToggleButtonGroup-grouped": {
            margin: 0,
            border: `1px solid ${theme.palette.divider}`,
            borderRadius: "12px !important",
          },
        }}
      >
        {choices.map((option) => (
          <ToggleButton
            key={option.value}
            value={option.value}
            sx={{
              fontFamily: theme.typography.fontFamily,
              fontWeight: 700,
              paddingY: 1,
              "&.Mui-selected, &.Mui-selected:hover": {
                backgroundColor:
                  option.value === "delete"
                    ? theme.palette.error.main
                    : theme.palette.primary.main,
                color: "#fff",
              },
            }}
          >
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {choice === "delete" ? (
        <Typography
          sx={{ fontSize: "0.85rem", color: theme.palette.error.main }}
        >
          保存すると、この日のレッスンを記録から消します。お休みになった日など、レッスン自体がなかった日に使います。
        </Typography>
      ) : (
        <CustomCheckbox
          label="単発（年間カウントに含めない）"
          name="countable"
          checked={!countable}
          onChange={(checked) => setCountable(!checked)}
        />
      )}
    </AppDialog>
  );
}
