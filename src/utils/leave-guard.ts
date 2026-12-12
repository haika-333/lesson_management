// 保存していない変更がある画面から離れる前に確かめるための、アプリ内の目印。
// 画面（生徒画面など）が文言を置き、メニューの移動やログアウトがそれを見て確認を出す。
let leaveMessage: string | null = null;

export const setLeaveGuard = (message: string | null) => {
  leaveMessage = message;
};

// 離れてよければ true。保存していない変更があるときは確認を出し、その答えを返す
export const confirmLeave = (): boolean =>
  leaveMessage === null || window.confirm(leaveMessage);

export const hasLeaveGuard = (): boolean => leaveMessage !== null;
