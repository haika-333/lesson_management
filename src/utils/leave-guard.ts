// 保存していない変更がある画面から離れる前に確かめるための、アプリ内の目印。
// 画面（生徒画面など）が文言を置き、メニューの移動やログアウトがそれを見て確認を出す。
let leaveMessage: string | null = null;

export const setLeaveGuard = (message: string | null) => {
  leaveMessage = message;
};

// 保存していない変更があれば、その確認の文言を返す（なければ null）
export const getLeaveMessage = (): string | null => leaveMessage;
