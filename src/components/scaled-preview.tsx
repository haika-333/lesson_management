"use client";

import { useEffect, useRef, useState } from "react";
import { Box } from "@mui/material";

// A4 横長(297mm)を 96dpi で px 換算した基準キャンバス幅
const PREVIEW_DESIGN_WIDTH = 1123;
const A4_LANDSCAPE_RATIO = 210 / 297;

// 印刷時と同じ比率・レイアウトのまま、コンテナ幅に合わせて等倍縮小して表示する
export function ScaledPreview({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      setWidth(entries[0].contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = width > 0 ? width / PREVIEW_DESIGN_WIDTH : 0;
  const designHeight = PREVIEW_DESIGN_WIDTH * A4_LANDSCAPE_RATIO;

  return (
    <Box
      ref={ref}
      className="calendar-preview-frame"
      sx={{
        width: "100%",
        height: width > 0 ? designHeight * scale : "auto",
        overflow: "hidden",
      }}
    >
      <Box
        className="calendar-preview-scale"
        sx={{
          width: PREVIEW_DESIGN_WIDTH,
          height: designHeight,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          visibility: width > 0 ? "visible" : "hidden",
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
