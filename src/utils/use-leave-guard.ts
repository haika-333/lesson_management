import { useEffect, useRef } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { setLeaveGuard } from "@/utils/leave-guard";

export const LEAVE_MESSAGE =
  "保存していない変更があります。保存せずに離れますか？";

// 保存していない変更があるあいだ、メニューでの移動・再読み込み・戻るボタンの前に確かめる
export function useLeaveGuard(hasUnsavedChanges: boolean) {
  const confirm = useConfirm();
  // 戻るボタンの受け口は一度だけ登録するので、最新の値は ref から読む
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const hasUnsavedRef = useRef(false);
  hasUnsavedRef.current = hasUnsavedChanges;
  const isLeavingRef = useRef(false);
  const isMarkPushedRef = useRef(false);

  useEffect(() => {
    setLeaveGuard(hasUnsavedChanges ? LEAVE_MESSAGE : null);
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isLeavingRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    // 戻るボタンは止められないので、同じ画面の目印を1つ積み、戻ったときに確かめる
    if (!isMarkPushedRef.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      isMarkPushedRef.current = true;
    }
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const handlePopState = async () => {
      if (!isMarkPushedRef.current || isLeavingRef.current) return;
      if (!hasUnsavedRef.current) {
        isLeavingRef.current = true;
        window.history.back();
        return;
      }
      window.history.pushState(window.history.state, "", window.location.href);
      const confirmed = await confirmRef.current({
        title: LEAVE_MESSAGE,
        confirmLabel: "離れる",
        cancelLabel: "とどまる",
      });
      if (confirmed) {
        isLeavingRef.current = true;
        window.history.go(-2);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      setLeaveGuard(null);
    };
  }, []);
}
