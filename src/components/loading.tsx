import { Box, CircularProgress, Typography } from "@mui/material";
import { theme } from "@/library/theme";

export default function LoadingScreen() {
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        height: "100vh",
        width: "100vw",
        backgroundColor: theme.palette.background.default,
        zIndex: 9999,
      }}
    >
      <CircularProgress
        size={60}
        thickness={4}
        sx={{ color: theme.palette.primary.main }}
      />
      <Typography
        variant="h6"
        sx={{ mt: 3, color: theme.palette.text.primary }}
      >
        Loading...
      </Typography>
    </Box>
  );
}

// 枠の中で使う小さな読み込み中の表示（データが届くまで「ありません」と出さないため）
export function LoadingBlock() {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        gap: 1.5,
        py: 3,
        color: theme.palette.text.secondary,
      }}
    >
      <CircularProgress size={20} sx={{ color: theme.palette.primary.main }} />
      <Typography sx={{ color: "inherit" }}>読み込み中…</Typography>
    </Box>
  );
}
