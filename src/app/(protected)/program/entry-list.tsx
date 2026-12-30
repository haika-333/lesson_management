"use client";

import { memo } from "react";
import { Box, IconButton, Typography } from "@mui/material";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import KeyboardArrowUpRoundedIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CustomTextField, SuggestTextField } from "@/components/input";
import { theme } from "@/library/theme";
import type {
  PartKey,
  Performer,
  Piece,
  ProgramEntry,
} from "@/utils/recital";

const NOTE_OPTIONS = [
  "年少",
  "年中",
  "年長",
  "小1",
  "小2",
  "小3",
  "小4",
  "小5",
  "小6",
  "中1",
  "中2",
  "中3",
  "高1",
  "高2",
  "高3",
  "お母様",
  "お父様",
];

type UpdateEntries = (
  part: PartKey,
  update: (entries: ProgramEntry[]) => ProgramEntry[]
) => void;

const replaceAt = <Item,>(items: Item[], index: number, item: Item) =>
  items.map((current, currentIndex) =>
    currentIndex === index ? item : current
  );

const removeAt = <Item,>(items: Item[], index: number) =>
  items.filter((_item, currentIndex) => currentIndex !== index);

function AddButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifySelf: "start",
        fontSize: "0.85rem",
        fontWeight: 600,
        paddingY: 0.5,
        color: theme.palette.secondary.dark,
      }}
    >
      <AddRoundedIcon fontSize="small" />
      {label}
    </Box>
  );
}

interface EntryRowProps {
  part: PartKey;
  entry: ProgramEntry;
  number: number;
  isLast: boolean;
  studentNames: string[];
  onUpdate: UpdateEntries;
}

// 入力のたびに全部の行を描き直さないよう memo にする
const EntryRow = memo(function EntryRow({
  part,
  entry,
  number,
  isLast,
  studentNames,
  onUpdate,
}: EntryRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: entry.id });

  const change = (changes: Partial<ProgramEntry>) =>
    onUpdate(part, (entries) =>
      entries.map((current) =>
        current.id === entry.id ? { ...current, ...changes } : current
      )
    );
  const changePerformer = (index: number, changes: Partial<Performer>) =>
    change({
      performers: replaceAt(entry.performers, index, {
        ...entry.performers[index],
        ...changes,
      }),
    });
  const changePiece = (index: number, changes: Partial<Piece>) =>
    change({
      pieces: replaceAt(entry.pieces, index, {
        ...entry.pieces[index],
        ...changes,
      }),
    });
  const move = (offset: number) =>
    onUpdate(part, (entries) => {
      const index = entries.findIndex((current) => current.id === entry.id);
      return arrayMove(entries, index, index + offset);
    });

  return (
    <Box
      ref={setNodeRef}
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "auto 1fr auto",
          md: "auto 28px minmax(0, 1fr) minmax(0, 1.4fr) auto",
        },
        alignItems: "start",
        columnGap: 1,
        rowGap: 1.5,
        paddingY: 1.5,
        borderBottom: `1px solid ${theme.palette.primary.light}`,
        backgroundColor: theme.palette.background.paper,
        position: "relative",
        zIndex: isDragging ? 1 : "auto",
        boxShadow: isDragging ? 4 : 0,
      }}
      // ドラッグ中の位置は動かすたびに変わるので style で渡す
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <IconButton
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        size="small"
        aria-label={`${number}番をドラッグして並べ替え`}
        sx={{ cursor: "grab", touchAction: "none" }}
      >
        <DragIndicatorRoundedIcon />
      </IconButton>
      <Typography sx={{ fontWeight: 700, paddingTop: 0.75 }}>
        {number}
      </Typography>

      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridColumn: { xs: "1 / -1", md: "auto" },
          gridRow: { xs: 2, md: "auto" },
        }}
      >
        {entry.performers.map((performer, index) => (
          <Box key={index} sx={{ display: "flex", gap: 1 }}>
            <SuggestTextField
              label="名前"
              value={performer.name}
              options={studentNames}
              onChange={(name) => changePerformer(index, { name })}
            />
            <Box sx={{ width: 120, flexShrink: 0 }}>
              <SuggestTextField
                label="学年など"
                value={performer.note}
                options={NOTE_OPTIONS}
                onChange={(note) => changePerformer(index, { note })}
              />
            </Box>
            {entry.performers.length > 1 && (
              <IconButton
                size="small"
                aria-label="この人を外す"
                onClick={() =>
                  change({ performers: removeAt(entry.performers, index) })
                }
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        ))}
        {part === "duet" && (
          <AddButton
            label="人を追加"
            onClick={() =>
              change({
                performers: [...entry.performers, { name: "", note: "" }],
              })
            }
          />
        )}
      </Box>

      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridColumn: { xs: "1 / -1", md: "auto" },
          gridRow: { xs: 3, md: "auto" },
        }}
      >
        {entry.pieces.map((piece, index) => (
          <Box key={index} sx={{ display: "flex", gap: 1 }}>
            <CustomTextField
              label="曲名"
              name="title"
              size="small"
              value={piece.title}
              sx={{ flex: 1.5 }}
              onChange={(e) => changePiece(index, { title: e.target.value })}
            />
            <CustomTextField
              label="作者"
              name="composer"
              size="small"
              value={piece.composer}
              sx={{ flex: 1 }}
              onChange={(e) =>
                changePiece(index, { composer: e.target.value })
              }
            />
            {entry.pieces.length > 1 && (
              <IconButton
                size="small"
                aria-label="この曲を外す"
                onClick={() =>
                  change({ pieces: removeAt(entry.pieces, index) })
                }
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        ))}
        <AddButton
          label="曲を追加"
          onClick={() =>
            change({ pieces: [...entry.pieces, { title: "", composer: "" }] })
          }
        />
      </Box>

      <Box
        sx={{
          display: "flex",
          gridColumn: { xs: 3, md: "auto" },
          gridRow: { xs: 1, md: "auto" },
        }}
      >
        <IconButton
          size="small"
          aria-label={`${number}番を上へ`}
          disabled={number === 1}
          onClick={() => move(-1)}
        >
          <KeyboardArrowUpRoundedIcon />
        </IconButton>
        <IconButton
          size="small"
          aria-label={`${number}番を下へ`}
          disabled={isLast}
          onClick={() => move(1)}
        >
          <KeyboardArrowDownRoundedIcon />
        </IconButton>
        <IconButton
          size="small"
          aria-label={`${number}番を削除`}
          onClick={() =>
            onUpdate(part, (entries) =>
              entries.filter((current) => current.id !== entry.id)
            )
          }
        >
          <DeleteOutlineRoundedIcon />
        </IconButton>
      </Box>
    </Box>
  );
});

interface EntryListProps {
  part: PartKey;
  entries: ProgramEntry[];
  studentNames: string[];
  emptyMessage: string;
  onUpdate: UpdateEntries;
}

export function EntryList({
  part,
  entries,
  studentNames,
  emptyMessage,
  onUpdate,
}: EntryListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onUpdate(part, (current) =>
      arrayMove(
        current,
        current.findIndex((entry) => entry.id === active.id),
        current.findIndex((entry) => entry.id === over.id)
      )
    );
  };

  if (entries.length === 0) {
    return (
      <Typography
        sx={{
          textAlign: "center",
          color: theme.palette.text.secondary,
          paddingY: 3,
        }}
      >
        {emptyMessage}
      </Typography>
    );
  }

  return (
    <DndContext
      id={`program-${part}`}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={entries.map((entry) => entry.id)}
        strategy={verticalListSortingStrategy}
      >
        {entries.map((entry, index) => (
          <EntryRow
            key={entry.id}
            part={part}
            entry={entry}
            number={index + 1}
            isLast={index === entries.length - 1}
            studentNames={studentNames}
            onUpdate={onUpdate}
          />
        ))}
      </SortableContext>
    </DndContext>
  );
}
