import { theme } from "@/library/theme";
import { alpha, Button, SxProps, Theme } from "@mui/material";
import { ReactNode } from "react";

interface BtnProps {
  label: string;
  sx?: SxProps<Theme>;
  disabled?: boolean;
  startIcon?: ReactNode; // 文字の前に付けるアイコン
  onClick: () => void;
}

export function MainBtn({ label, sx, disabled, startIcon, onClick }: BtnProps) {
  const defaultSx: SxProps<Theme> = {
    backgroundColor: theme.palette.primary.main,
    color: "#fff",
    padding: { xs: "8px 14px", sm: "12px 16px" },
    borderRadius: "20px",
    fontWeight: 600,
    fontFamily: theme.typography.fontFamily,
    fontSize: "1rem",
    textTransform: "none",
    transition: "all 0.3s ease",
    "&:hover": {
      backgroundColor: theme.palette.primary.dark,
    },
  };

  return (
    <Button
      variant="contained"
      onClick={onClick}
      disabled={disabled}
      startIcon={startIcon}
      sx={{ ...(defaultSx as object), ...(sx as object) }}
    >
      {label}
    </Button>
  );
}

export function SubBtn({ label, sx, disabled, startIcon, onClick }: BtnProps) {
  const defaultSx: SxProps<Theme> = {
    backgroundColor: "#fff",
    color: theme.palette.secondary.dark,
    padding: { xs: "8px 14px", sm: "12px 16px" },
    borderRadius: "20px",
    border: `1.5px solid ${theme.palette.secondary.dark}`,
    fontWeight: 600,
    fontFamily: theme.typography.fontFamily,
    fontSize: "1rem",
    textTransform: "none",
    transition: "all 0.3s ease",
    "&:hover": {
      backgroundColor: theme.palette.secondary.light,
      borderColor: theme.palette.secondary.dark,
    },
  };

  return (
    <Button
      variant="outlined"
      onClick={onClick}
      disabled={disabled}
      startIcon={startIcon}
      sx={{ ...(defaultSx as object), ...(sx as object) }}
    >
      {label}
    </Button>
  );
}

// 削除など、消す操作のための赤枠のボタン。形は SubBtn とそろえる
export function DeleteBtn({ sx, ...props }: BtnProps) {
  const dangerSx: SxProps<Theme> = {
    color: theme.palette.error.main,
    borderColor: theme.palette.error.main,
    "&:hover": {
      backgroundColor: alpha(theme.palette.error.main, 0.08),
      borderColor: theme.palette.error.dark,
    },
  };

  return (
    <SubBtn {...props} sx={{ ...(dangerSx as object), ...(sx as object) }} />
  );
}
