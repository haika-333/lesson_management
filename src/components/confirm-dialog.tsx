"use client";

import { Typography } from "@mui/material";
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { AppDialog } from "@/components/app-dialog";
import { theme } from "@/library/theme";

export interface ConfirmOptions {
  title: string;
  // タイトルの下に添える説明（なくてもよい）
  message?: string;
  // 右のボタン（既定は「OK」）
  confirmLabel?: string;
  // 左のボタン（既定は「やめる」）
  cancelLabel?: string;
  // 削除など取り返しのつかない操作は、右のボタンを赤くする
  danger?: boolean;
}

type ConfirmFunction = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFunction | null>(null);

// アプリ共通の確認の小窓。ブラウザ標準の confirm の代わりに使う。
// 使う側は `if (!(await confirm({ title: "…" }))) return;` のように答えを待つ
export function ConfirmProvider({ children }: PropsWithChildren) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  // 答えを返す先。小窓が開いているあいだだけ持つ
  const resolveRef = useRef<((answer: boolean) => void) | null>(null);

  const answer = useCallback((value: boolean) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback<ConfirmFunction>((nextOptions) => {
    // 前の確認が答えを待っていたら「やめる」として終わらせてから、新しい確認を出す
    resolveRef.current?.(false);
    setOptions(nextOptions);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AppDialog
        open={open}
        title={options?.title ?? ""}
        primaryLabel={options?.confirmLabel ?? "OK"}
        cancelLabel={options?.cancelLabel ?? "やめる"}
        primaryDanger={options?.danger}
        onPrimary={() => answer(true)}
        onClose={() => answer(false)}
        maxWidth="xs"
      >
        {options?.message && (
          <Typography
            sx={{
              fontFamily: theme.typography.fontFamily,
              color: theme.palette.text.secondary,
              whiteSpace: "pre-line",
            }}
          >
            {options.message}
          </Typography>
        )}
      </AppDialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFunction {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error("useConfirm は ConfirmProvider の中で使ってください");
  }
  return confirm;
}
