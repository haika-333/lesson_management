import { PropsWithChildren, ReactNode } from "react";
import { Box } from "@mui/material";

interface PageActionsProps {
  // 削除のボタン。ほかの操作と押し間違えないよう、左端に離して置く
  deleteButton?: ReactNode;
}

// 画面の一番下に置く操作ボタンの並び。
// 右下に寄せ、メインのボタン（MainBtn）が一番右になるよう最後に書く
export function PageActions({
  deleteButton,
  children,
}: PropsWithChildren<PageActionsProps>) {
  return (
    <Box
      sx={{
        display: "flex",
        // スマホでは幅いっぱいに並べ、削除は一番下に離す
        flexDirection: { xs: "column-reverse", sm: "row" },
        justifyContent: "space-between",
        alignItems: { xs: "stretch", sm: "center" },
        gap: { xs: 4, sm: 2 },
      }}
    >
      {deleteButton && (
        <Box sx={{ alignSelf: { xs: "flex-start", sm: "center" } }}>
          {deleteButton}
        </Box>
      )}
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 2,
          marginLeft: { sm: "auto" },
          "& > button": { flexGrow: { xs: 1, sm: 0 } },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
