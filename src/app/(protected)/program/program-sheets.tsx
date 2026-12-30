"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, Typography } from "@mui/material";
import { ScaledPreview } from "@/components/scaled-preview";
import { theme } from "@/library/theme";
import {
  buildBlocks,
  FONT_SIZES,
  layoutProgram,
  type ProgramBlock,
  type ProgramEntry,
  type ProgramLayout,
  type ProgramPage,
  type Recital,
  type RecitalImages,
} from "@/utils/recital";

// A4 横を半分に折った1ページ（A5 縦）の大きさ(mm)
const PAGE_WIDTH = 148.5;
const PAGE_HEIGHT = 210;
const PX_PER_MM = 96 / 25.4;

const PROGRAM_FONT = `"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`;

// 印刷用の紙面は body の直下に置き、印刷のときはそれだけを出す
// （画面側を visibility で隠すと、編集欄の高さのぶん白紙のページが増えるため）
const PRINT_CSS = `
.program-print {
  display: none;
}
@media print {
  @page {
    size: A4 landscape;
    margin: 0;
  }
  html, body {
    background: #fff !important;
    overflow: visible !important;
    padding: 0 !important;
    margin: 0 !important;
  }
  body > *:not(.program-print) {
    display: none !important;
  }
  .program-print {
    display: block !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .program-sheet {
    break-after: page;
    break-inside: avoid;
  }
  .program-sheet:last-child {
    break-after: auto;
  }
}
`;

// 連弾の名前の欄の幅の上限と、作者の欄の幅の上限(em)
const MAX_DUET_NAME_WIDTH = 17;
const MAX_COMPOSER_WIDTH = 8;
// 名前を1行に収めるために縮める下限。これより縮めると読めないので折り返す
const MIN_NAME_SCALE = 0.7;

interface DuetColumns {
  nameWidth: number; // em
  composerWidth: number; // em
  nameScales: Map<string, number>; // 組の id ごとの、名前の文字の縮め方
}

const formatPerformers = (entry: ProgramEntry) =>
  entry.performers
    .map(({ name, note }) => (note ? `${name}（${note}）` : name))
    .join("・");

// 連弾の名前が2段にならないよう、一番長い組に合わせて欄の幅を決める。
// 上限を超える組だけ、文字を縮めて1行に収める
const measureDuetColumns = (entries: ProgramEntry[]): DuetColumns => {
  const context = document.createElement("canvas").getContext("2d");
  const measure = (text: string) => {
    if (!context) return text.length;
    context.font = `100px ${PROGRAM_FONT}`;
    // 端数で折り返さないよう、少しだけ余裕を足す
    return context.measureText(text).width / 100 + 0.1;
  };
  const nameWidths = entries.map((entry) => measure(formatPerformers(entry)));
  const composerWidths = entries.flatMap((entry) =>
    entry.pieces.map((piece) => measure(piece.composer))
  );
  const nameWidth = Math.min(Math.max(0, ...nameWidths), MAX_DUET_NAME_WIDTH);
  return {
    nameWidth,
    composerWidth: Math.min(Math.max(0, ...composerWidths), MAX_COMPOSER_WIDTH),
    nameScales: new Map(
      entries.map((entry, index) => [
        entry.id,
        Math.min(1, nameWidth / nameWidths[index]),
      ])
    ),
  };
};

interface BlockViewProps {
  block: ProgramBlock;
  duetColumns: DuetColumns;
}

function BlockView({ block, duetColumns }: BlockViewProps) {
  if (block.type === "heading") {
    return (
      <Box
        data-block-key={block.key}
        sx={{
          textAlign: "center",
          fontSize: "1.7em",
          fontWeight: 700,
          letterSpacing: "0.12em",
          lineHeight: 1.3,
          paddingBottom: "0.2em",
        }}
      >
        {block.label}
      </Box>
    );
  }

  const { entry, number, part } = block;
  const nameScale = duetColumns.nameScales.get(entry.id) ?? 1;
  const composerWidth =
    part === "solo" ? MAX_COMPOSER_WIDTH : duetColumns.composerWidth;
  return (
    <Box
      data-block-key={block.key}
      sx={{
        display: "grid",
        gridTemplateColumns:
          part === "solo"
            ? "1.8em minmax(0, 11em) minmax(0, 1fr)"
            : `1.8em ${duetColumns.nameWidth}em minmax(0, 1fr)`,
        columnGap: "0.6em",
        alignItems: "center",
        lineHeight: 1.35,
      }}
    >
      <Box>{number}</Box>
      {part === "solo" ? (
        <Box sx={{ display: "flex", flexWrap: "wrap" }}>
          {entry.performers.map((performer, index) => (
            <Box key={index} sx={{ display: "flex", maxWidth: "100%" }}>
              {/* 学年の位置が縦にそろうよう、名前の幅を取っておく */}
              <Box sx={{ minWidth: "6.4em" }}>{performer.name}</Box>
              {performer.note && (
                <Box sx={{ flexShrink: 0 }}>（{performer.note}）</Box>
              )}
            </Box>
          ))}
        </Box>
      ) : (
        <Box
          sx={
            nameScale >= MIN_NAME_SCALE
              ? { fontSize: `${nameScale}em`, whiteSpace: "nowrap" }
              : { fontSize: `${MIN_NAME_SCALE}em` }
          }
        >
          {formatPerformers(entry)}
        </Box>
      )}
      <Box>
        {entry.pieces.map((piece, index) => (
          <Box
            key={index}
            sx={{
              display: "grid",
              gridTemplateColumns: `minmax(0, 1fr) ${composerWidth}em`,
              columnGap: "0.8em",
              // 片方だけ2段になっても、もう片方が上に寄らないようにする
              alignItems: "center",
            }}
          >
            <Box sx={{ overflowWrap: "anywhere" }}>{piece.title}</Box>
            <Box sx={{ overflowWrap: "anywhere" }}>{piece.composer}</Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function BackgroundImage({ src }: { src: string }) {
  if (!src) return null;
  return (
    <Box
      component="img"
      src={src}
      alt=""
      sx={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "cover",
      }}
    />
  );
}

const HALF_SX = {
  position: "relative",
  width: `${PAGE_WIDTH}mm`,
  height: `${PAGE_HEIGHT}mm`,
  flexShrink: 0,
  overflow: "hidden",
};

interface ProgramHalfProps {
  page: ProgramPage;
  fontSize: number;
  recital: Recital;
  background: string;
  duetColumns: DuetColumns;
}

function ProgramHalf({
  page,
  fontSize,
  recital,
  background,
  duetColumns,
}: ProgramHalfProps) {
  return (
    <Box sx={HALF_SX}>
      <BackgroundImage src={background} />
      <Box
        sx={{
          position: "absolute",
          top: `${recital.marginTop}mm`,
          left: `${recital.marginSide}mm`,
          right: `${recital.marginSide}mm`,
          display: "flex",
          flexDirection: "column",
          gap: `${page.gap}px`,
          fontSize: `${fontSize}pt`,
        }}
      >
        {page.blocks.map((block) => (
          <BlockView key={block.key} block={block} duetColumns={duetColumns} />
        ))}
      </Box>
    </Box>
  );
}

function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        display: "flex",
        width: `${PAGE_WIDTH * 2}mm`,
        height: `${PAGE_HEIGHT}mm`,
        overflow: "hidden",
        backgroundColor: "#fff",
        color: "#222",
        fontFamily: PROGRAM_FONT,
      }}
    >
      {children}
    </Box>
  );
}

interface SheetItem {
  key: string;
  label: string;
  node: React.ReactNode;
}

const buildSheets = (
  recital: Recital,
  images: RecitalImages,
  layout: ProgramLayout,
  duetColumns: DuetColumns
): SheetItem[] => {
  const renderHalf = (page: ProgramPage, background: string) => (
    <ProgramHalf
      page={page}
      fontSize={layout.fontSize}
      recital={recital}
      background={background}
      duetColumns={duetColumns}
    />
  );
  const { pages } = layout;
  const sheets: SheetItem[] = [
    {
      key: "outer",
      label: "外側（左が裏表紙、右が表紙）",
      node: (
        <Sheet>
          <Box sx={HALF_SX} />
          <Box sx={HALF_SX}>
            <BackgroundImage src={images.cover} />
          </Box>
        </Sheet>
      ),
    },
    {
      key: "inner",
      label: "内側",
      node: (
        <Sheet>
          {renderHalf(pages[0], images.left)}
          {renderHalf(pages[pages.length - 1], images.right)}
        </Sheet>
      ),
    },
  ];
  // 挟む紙は、同じ内容を左右に2つ並べ、切ると2部できるようにする。
  // 開いたときに表は右側、裏は左側に来るので、背景もそれに合わせる
  for (let index = 1; index < pages.length - 1; index++) {
    const isFront = index % 2 === 1;
    const background = isFront ? images.right : images.left;
    sheets.push({
      key: `insert-${index}`,
      label: `挟む紙${pages.length > 4 ? Math.ceil(index / 2) : ""}の${
        isFront ? "表" : "裏"
      }（半分に切ると2部できます）`,
      node: (
        <Sheet>
          {renderHalf(pages[index], background)}
          {renderHalf(pages[index], background)}
        </Sheet>
      ),
    });
  }
  return sheets;
};

const isSameLayout = (a: ProgramLayout | null, b: ProgramLayout | null) =>
  JSON.stringify(a) === JSON.stringify(b);

interface ProgramSheetsProps {
  recital: Recital;
  images: RecitalImages;
}

// プレビューと、印刷用の紙面をまとめて出す
export function ProgramSheets({ recital, images }: ProgramSheetsProps) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ProgramLayout | null>(null);
  const blocks = useMemo(() => buildBlocks(recital), [recital]);
  const duetColumns = useMemo(
    () => measureDuetColumns(recital.duet),
    [recital.duet]
  );

  // 曲名の折り返しで行の高さが変わるので、実際に組んだ高さを測ってから割り振る
  useLayoutEffect(() => {
    const container = measureRef.current;
    if (!container) return;
    const measured = Array.from(container.children).map((column, index) => ({
      fontSize: FONT_SIZES[index],
      heights: new Map(
        Array.from(
          column.querySelectorAll<HTMLElement>("[data-block-key]")
        ).map((element) => [
          element.dataset.blockKey ?? "",
          element.getBoundingClientRect().height,
        ])
      ),
    }));
    const capacity =
      (PAGE_HEIGHT - recital.marginTop - recital.marginBottom) * PX_PER_MM;
    const nextLayout = layoutProgram(blocks, measured, capacity);
    setLayout((current) =>
      isSameLayout(current, nextLayout) ? current : nextLayout
    );
  }, [blocks, recital, duetColumns]);

  const sheets = useMemo(
    () => (layout ? buildSheets(recital, images, layout, duetColumns) : []),
    [recital, images, layout, duetColumns]
  );
  const insertCount = layout ? (layout.pages.length - 2) / 2 : 0;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <Box
        ref={measureRef}
        aria-hidden
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          width: 0,
          height: 0,
          overflow: "hidden",
          visibility: "hidden",
          fontFamily: PROGRAM_FONT,
        }}
      >
        {FONT_SIZES.map((fontSize) => (
          <Box
            key={fontSize}
            sx={{
              width: `${PAGE_WIDTH - recital.marginSide * 2}mm`,
              fontSize: `${fontSize}pt`,
            }}
          >
            {[...blocks.solo, ...blocks.duet].map((block) => (
              <BlockView key={block.key} block={block} duetColumns={duetColumns} />
            ))}
          </Box>
        ))}
      </Box>

      {layout && (
        <Typography sx={{ fontSize: "0.9rem", marginBottom: 2 }}>
          {insertCount === 0
            ? "挟む紙なしで収まっています。"
            : `1枚に収まらないため、挟む紙が${insertCount}枚あります。`}
          （曲目の文字 {layout.fontSize}pt）
        </Typography>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "repeat(2, 1fr)" },
          gap: 3,
        }}
      >
        {sheets.map((sheet) => (
          <Box key={sheet.key} sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: "0.85rem",
                color: theme.palette.text.secondary,
                marginBottom: 0.5,
              }}
            >
              {sheet.label}
            </Typography>
            <Box
              sx={{
                position: "relative",
                border: `1.5px solid ${theme.palette.primary.main}`,
                overflow: "hidden",
              }}
            >
              <ScaledPreview>{sheet.node}</ScaledPreview>
              {/* 折る・切る位置の目印。印刷には出ない */}
              <Box
                sx={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: "50%",
                  borderLeft: `1px dashed ${theme.palette.secondary.main}`,
                }}
              />
            </Box>
          </Box>
        ))}
      </Box>

      {createPortal(
        <div className="program-print">
          {sheets.map((sheet) => (
            <div key={sheet.key} className="program-sheet">
              {sheet.node}
            </div>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}
