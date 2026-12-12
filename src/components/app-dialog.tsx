"use client";

import {
  Breakpoint,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import { PropsWithChildren } from "react";
import { MainBtn, SubBtn } from "@/components/button";
import { theme } from "@/library/theme";

interface AppDialogProps {
  open: boolean;
  title: string;
  // 右下のボタン（既定は「保存」）
  primaryLabel?: string;
  onPrimary: () => void;
  // 左下のボタン（既定は「やめる」）。押すと閉じる
  cancelLabel?: string;
  onClose: () => void;
  // 保存中は右のボタンを押せなくする（通信が止まっても閉じられるよう、やめるは押せるままにする）
  busy?: boolean;
  // 小窓の最大幅（既定は sm）
  maxWidth?: Breakpoint;
  // 削除など取り返しのつかない操作のとき、右のボタンを赤くする
  primaryDanger?: boolean;
}

const ACTION_BUTTON_SX = { minWidth: { sm: 140 } };

// アプリ共通の小窓。タイトル・中身・「やめる（左）」「保存（右）」の並びをそろえる
export function AppDialog({
  open,
  title,
  primaryLabel = "保存",
  onPrimary,
  cancelLabel = "やめる",
  onClose,
  busy = false,
  maxWidth = "sm",
  primaryDanger = false,
  children,
}: PropsWithChildren<AppDialogProps>) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
      <DialogTitle
        sx={{
          fontFamily: theme.typography.fontFamily,
          fontWeight: 700,
          fontSize: { xs: "1rem", sm: "1.15rem" },
        }}
      >
        {title}
      </DialogTitle>
      {/* 中身がない確認だけの小窓では、タイトルの下に余白を作らない */}
      {children && (
        <DialogContent sx={{ display: "grid", gap: 2 }}>
          {children}
        </DialogContent>
      )}
      <DialogActions
        disableSpacing
        sx={{
          padding: 2,
          gap: 1,
          // スマホでは2つを同じ幅で半分ずつに並べる（枠線の太さの違いで幅がずれないよう grid にする）
          display: { xs: "grid", sm: "flex" },
          gridTemplateColumns: "1fr 1fr",
          justifyContent: "space-between",
        }}
      >
        {/* 広い画面では、幅をそろえて目立たせる */}
        <SubBtn label={cancelLabel} onClick={onClose} sx={ACTION_BUTTON_SX} />
        <MainBtn
          label={primaryLabel}
          disabled={busy}
          onClick={onPrimary}
          sx={
            primaryDanger
              ? {
                  ...ACTION_BUTTON_SX,
                  backgroundColor: theme.palette.error.main,
                  "&:hover": { backgroundColor: theme.palette.error.dark },
                }
              : ACTION_BUTTON_SX
          }
        />
      </DialogActions>
    </Dialog>
  );
}
