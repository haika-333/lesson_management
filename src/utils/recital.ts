import type { DocumentData } from "firebase/firestore";

// 発表会プログラムのデータと、曲目を紙面のページに割り振る処理

export interface Performer {
  name: string;
  note: string; // 学年や「お母様」などの添え書き
}

export interface Piece {
  title: string;
  composer: string;
}

export interface ProgramEntry {
  id: string;
  performers: Performer[];
  pieces: Piece[];
}

export type PartKey = "solo" | "duet";

export interface Recital {
  name: string;
  solo: ProgramEntry[];
  duet: ProgramEntry[];
  // 曲目のまわりの余白(mm)。背景の飾りと文字が重ならないように変えられる
  marginTop: number;
  marginBottom: number;
  marginSide: number;
}

// 曲目のまわりの余白の初期値(mm)。「推奨に戻す」でもこの値に戻す
export const DEFAULT_MARGINS = {
  marginTop: 20,
  marginBottom: 15,
  marginSide: 12,
};

export const IMAGE_KEYS = ["cover", "left", "right"] as const;
export type ImageKey = (typeof IMAGE_KEYS)[number];
export type RecitalImages = Record<ImageKey, string>;

export const EMPTY_IMAGES: RecitalImages = { cover: "", left: "", right: "" };

export const createEntry = (
  performerNames: string[],
  id: string = crypto.randomUUID()
): ProgramEntry => ({
  id,
  performers: performerNames.map((name) => ({ name, note: "" })),
  pieces: [{ title: "", composer: "" }],
});

export const createRecital = (studentNames: string[]): Recital => ({
  name: `${new Date().getFullYear()}年 発表会`,
  solo: studentNames.map((name) => createEntry([name])),
  duet: [],
  ...DEFAULT_MARGINS,
});

const toEntries = (value: unknown): ProgramEntry[] => {
  if (!Array.isArray(value)) return [];
  return value.map((entry: DocumentData) => ({
    id: entry.id ?? crypto.randomUUID(),
    performers: (entry.performers ?? []).map((performer: DocumentData) => ({
      name: performer.name ?? "",
      note: performer.note ?? "",
    })),
    pieces: (entry.pieces ?? []).map((piece: DocumentData) => ({
      title: piece.title ?? "",
      composer: piece.composer ?? "",
    })),
  }));
};

export const toRecital = (data: DocumentData): Recital => ({
  name: data.name ?? "",
  solo: toEntries(data.solo),
  duet: toEntries(data.duet),
  marginTop: Number(data.marginTop ?? DEFAULT_MARGINS.marginTop),
  marginBottom: Number(data.marginBottom ?? DEFAULT_MARGINS.marginBottom),
  marginSide: Number(data.marginSide ?? DEFAULT_MARGINS.marginSide),
});

// ---- ページの割り振り ----

export type ProgramBlock =
  | { type: "heading"; key: string; label: string }
  | {
      type: "entry";
      key: string;
      part: PartKey;
      number: number;
      entry: ProgramEntry;
    };

export interface ProgramPage {
  blocks: ProgramBlock[];
  gap: number; // 行と行のあいだ(px)
}

export interface ProgramLayout {
  fontSize: number; // pt
  // 読む順。先頭が内側の左、末尾が内側の右、あいだは挟む紙の表・裏
  pages: ProgramPage[];
}

interface MeasuredBlock {
  block: ProgramBlock;
  height: number;
}

// 大きい文字から順に試す
export const FONT_SIZES = [9, 8.5, 8];
const MIN_GAP = 7;
const MAX_GAP = 24;
const MAX_INSERTS = 20;

export const buildBlocks = (
  recital: Recital
): Record<PartKey, ProgramBlock[]> => {
  const hasBoth = recital.solo.length > 0 && recital.duet.length > 0;
  const build = (part: PartKey, label: string): ProgramBlock[] =>
    recital[part].length === 0
      ? []
      : [
          { type: "heading", key: `${part}-heading`, label },
          ...recital[part].map(
            (entry, index): ProgramBlock => ({
              type: "entry",
              key: entry.id,
              part,
              number: index + 1,
              entry,
            })
          ),
        ];
  return {
    solo: build("solo", hasBoth ? "第1部" : "プログラム"),
    duet: build("duet", hasBoth ? "第2部 連弾" : "連弾"),
  };
};

// 上から順に詰める。pageCount に収まらなければ null
const fillPages = (
  items: MeasuredBlock[],
  pageCount: number,
  capacity: number
): MeasuredBlock[][] | null => {
  const pages: MeasuredBlock[][] = [[]];
  let used = 0;
  for (const [index, item] of items.entries()) {
    const next = items[index + 1];
    // 見出しだけがページの最後に残らないよう、次の行と一緒に置けるかを見る
    const required =
      item.block.type === "heading" && next
        ? item.height + MIN_GAP + next.height
        : item.height;
    if (required > capacity) return null;
    const current = pages[pages.length - 1];
    const offset = current.length > 0 ? used + MIN_GAP : 0;
    if (offset + required > capacity) {
      if (pages.length === pageCount) return null;
      pages.push([item]);
      used = item.height;
    } else {
      current.push(item);
      used = offset + item.height;
    }
  }
  while (pages.length < pageCount) pages.push([]);
  return pages;
};

// 各ページの量がなるべくそろうよう、収まる範囲で一番低い高さを探して詰める
const balancePages = (
  items: MeasuredBlock[],
  pageCount: number,
  capacity: number
) => {
  for (let percent = 10; percent <= 100; percent += 2) {
    const pages = fillPages(items, pageCount, (capacity * percent) / 100);
    if (pages) return { pages, percent };
  }
  return null;
};

// 第1部と第2部の境目でページを分ける。分けられなければ null
const splitByPart = (
  solo: MeasuredBlock[],
  duet: MeasuredBlock[],
  pageCount: number,
  capacity: number
): MeasuredBlock[][] | null => {
  if (solo.length === 0 || duet.length === 0) return null;
  let best: { pages: MeasuredBlock[][]; percent: number } | null = null;
  for (let soloPages = 1; soloPages < pageCount; soloPages++) {
    const first = balancePages(solo, soloPages, capacity);
    const second = balancePages(duet, pageCount - soloPages, capacity);
    if (!first || !second) continue;
    const percent = Math.max(first.percent, second.percent);
    if (!best || percent < best.percent) {
      best = { pages: [...first.pages, ...second.pages], percent };
    }
  }
  return best?.pages ?? null;
};

export interface MeasuredProgram {
  fontSize: number;
  heights: Map<string, number>; // ブロックの key ごとの高さ(px)
}

// 挟む紙がなるべく少なくなるように割り振る。
// 同じ枚数なら、部の境目で分ける形を優先し、だめなら続けて流す
export const layoutProgram = (
  blocks: Record<PartKey, ProgramBlock[]>,
  measured: MeasuredProgram[],
  capacity: number
): ProgramLayout | null => {
  const candidates = measured.map(({ fontSize, heights }) => {
    const attach = (block: ProgramBlock): MeasuredBlock => ({
      block,
      height: heights.get(block.key) ?? 0,
    });
    return {
      fontSize,
      solo: blocks.solo.map(attach),
      duet: blocks.duet.map(attach),
    };
  });

  const finish = (fontSize: number, pages: MeasuredBlock[][]) => ({
    fontSize,
    pages: pages.map((items) => {
      const total = items.reduce((sum, item) => sum + item.height, 0);
      const free = (capacity - total) / Math.max(items.length - 1, 1);
      return {
        blocks: items.map((item) => item.block),
        gap: Math.max(MIN_GAP, Math.min(MAX_GAP, free)),
      };
    }),
  });

  for (let inserts = 0; inserts <= MAX_INSERTS; inserts++) {
    const pageCount = 2 + inserts * 2;
    for (const { fontSize, solo, duet } of candidates) {
      const pages = splitByPart(solo, duet, pageCount, capacity);
      if (pages) return finish(fontSize, pages);
    }
    for (const { fontSize, solo, duet } of candidates) {
      const result = balancePages([...solo, ...duet], pageCount, capacity);
      if (result) return finish(fontSize, result.pages);
    }
  }
  return null;
};
