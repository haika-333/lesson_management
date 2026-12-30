"use client";

import { ChangeEvent, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { DeleteBtn, SubBtn } from "@/components/button";
import { theme } from "@/library/theme";
import { compressPageImage } from "@/utils/page-image";

interface ImageFieldProps {
  label: string;
  value: string;
  onChange: (dataUrl: string) => void;
}

const BUTTON_SX = { padding: "4px 12px", fontSize: "0.85rem" };

export function ImageField({ label, value, onChange }: ImageFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const handleSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    setProcessing(true);
    try {
      onChange(await compressPageImage(file));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "画像を処理できませんでした"
      );
    } finally {
      setProcessing(false);
      input.value = "";
    }
  };

  return (
    <Box sx={{ width: 150 }}>
      <Typography sx={{ fontSize: "0.85rem", fontWeight: 600, mb: 0.5 }}>
        {label}
      </Typography>
      <Box
        sx={{
          aspectRatio: "148.5 / 210",
          border: `1.5px solid ${theme.palette.primary.light}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          marginBottom: 1,
        }}
      >
        {value ? (
          <Box
            component="img"
            src={value}
            alt={`${label}の画像`}
            sx={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <Typography
            sx={{ fontSize: "0.8rem", color: theme.palette.text.secondary }}
          >
            画像なし
          </Typography>
        )}
      </Box>
      <input
        type="file"
        accept="image/png,image/jpeg"
        hidden
        ref={fileInputRef}
        onChange={handleSelect}
      />
      <Box sx={{ display: "flex", gap: 0.5 }}>
        <SubBtn
          label={processing ? "処理中..." : value ? "変更" : "画像を選択"}
          disabled={processing}
          sx={BUTTON_SX}
          onClick={() => fileInputRef.current?.click()}
        />
        {value && (
          <DeleteBtn
            label="削除"
            sx={BUTTON_SX}
            onClick={() => onChange("")}
          />
        )}
      </Box>
      {error && (
        <Typography
          sx={{
            marginTop: 0.5,
            fontSize: "0.8rem",
            color: theme.palette.error.main,
          }}
        >
          {error}
        </Typography>
      )}
    </Box>
  );
}
