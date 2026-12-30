import { createTheme } from "@mui/material/styles";
import "@fontsource/comic-neue";
import "@fontsource/zen-maru-gothic";

export const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#1f3a5f", // 紺（ヘッダー・ボタン）
      light: "#dde3ea", // 青みのライトグレー（区切り線／ホバー）
      dark: "#152a47", // 濃い紺
    },
    secondary: {
      main: "#8496ab", // 青みのグレー（入力欄の枠）
      light: "#e6eff9", // 淡い青（強調の背景）
      dark: "#2563a8", // 青（リンク・文字だけのボタン）
    },
    background: {
      default: "#f3f5f8", // 青みのごく薄いグレー
      paper: "#ffffff", // カードは白
    },
    text: {
      primary: "#1f2933", // 黒に近いグレー
      secondary: "#52606d", // グレー
    },
  },
  typography: {
    fontFamily: `"Comic Neue", "Zen Maru Gothic", "Helvetica", "Arial", sans-serif`,
    button: {
      textTransform: "none",
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    // 未入力の欄が入力済みに見えないよう、ラベルはいつも枠の上に置く
    MuiInputLabel: { defaultProps: { shrink: true } },
    MuiOutlinedInput: { defaultProps: { notched: true } },
  },
});
