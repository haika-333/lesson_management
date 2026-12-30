import { theme } from "@/library/theme";
import { SxProps, Typography } from "@mui/material";

interface CardTitleProps {
  label: string;
}

export function CardTitle({ label }: CardTitleProps) {
  return (
    <Typography
      sx={{
        fontSize: { xs: "18px", sm: "22px" },
        fontWeight: "bold",
        mb: 2,
        fontFamily: theme.typography.fontFamily,
        color: theme.palette.text.primary,
      }}
    >
      {label}
    </Typography>
  );
}

interface SectionTitleProps {
  label: string;
  sx?: SxProps;
}

export function SectionTitle({ label, sx }: SectionTitleProps) {
  const defaultSx = {
    marginBottom: 2,
    fontFamily: theme.typography.fontFamily,
  };
  return (
    <Typography sx={{ ...defaultSx, ...(sx as object) }}>{label}</Typography>
  );
}
