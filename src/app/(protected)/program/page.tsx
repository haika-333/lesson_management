"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AlertColor, Box, Divider, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/firebase";
import { useAuth } from "@/app/context/auth-context";
import Panel from "@/components/panel";
import { CardTitle, SectionTitle } from "@/components/title";
import { DeleteBtn, MainBtn, SubBtn } from "@/components/button";
import { PageActions } from "@/components/page-actions";
import { compareGrade } from "@/utils/grade";
import { CustomPulldown, CustomTextField } from "@/components/input";
import { LoadingBlock } from "@/components/loading";
import { Notice } from "@/components/notice";
import { useConfirm } from "@/components/confirm-dialog";
import { theme } from "@/library/theme";
import { LEAVE_MESSAGE, useLeaveGuard } from "@/utils/use-leave-guard";
import {
  createEntry,
  createRecital,
  DEFAULT_MARGINS,
  EMPTY_IMAGES,
  IMAGE_KEYS,
  toRecital,
  type ImageKey,
  type PartKey,
  type ProgramEntry,
  type Recital,
  type RecitalImages,
} from "@/utils/recital";
import { EntryList } from "./entry-list";
import { ImageField } from "./image-field";
import { ProgramSheets } from "./program-sheets";

interface SavedRecital {
  id: string;
  recital: Recital;
}

interface Draft {
  id: string | null; // まだ保存していない発表会は null
  recital: Recital;
  images: RecitalImages;
}

const IMAGE_LABELS: Record<ImageKey, string> = {
  cover: "表紙",
  left: "左ページの背景",
  right: "右ページの背景",
};

const MARGIN_OPTIONS = [5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50].map(
  (margin) => ({ id: margin, name: `${margin}mm` })
);

const NOTE_SX = {
  fontSize: "0.85rem",
  color: theme.palette.text.secondary,
  marginBottom: 2,
  lineHeight: 1.7,
};

const isSameDraft = (a: Draft, b: Draft) =>
  JSON.stringify(a.recital) === JSON.stringify(b.recital) &&
  IMAGE_KEYS.every((key) => a.images[key] === b.images[key]);

// 名前か曲名が空のままの行の数
const countIncomplete = (entries: ProgramEntry[]) =>
  entries.filter(
    (entry) =>
      entry.performers.some((performer) => !performer.name.trim()) ||
      entry.pieces.some((piece) => !piece.title.trim())
  ).length;

export default function ProgramPage() {
  const { user } = useAuth();
  const confirm = useConfirm();

  const [studentNames, setStudentNames] = useState<string[]>([]);
  const [savedRecitals, setSavedRecitals] = useState<SavedRecital[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [savedDraft, setSavedDraft] = useState<Draft | null>(null); //最後に読み込んだ（保存済みの）内容
  const [busy, setBusy] = useState(false); //保存・削除・切り替えの途中
  const [notice, setNotice] = useState({
    open: false,
    message: "",
    severity: "success" as AlertColor,
  });

  const showNotice = (message: string, severity: AlertColor = "success") =>
    setNotice({ open: true, message, severity });

  const openDraft = (nextDraft: Draft) => {
    setDraft(nextDraft);
    setSavedDraft(nextDraft);
  };

  const loadImages = async (
    userId: string,
    recitalId: string
  ): Promise<RecitalImages> => {
    const images = { ...EMPTY_IMAGES };
    await Promise.all(
      IMAGE_KEYS.map(async (key) => {
        const snapshot = await getDoc(
          doc(db, "users", userId, "recitals", recitalId, "images", key)
        );
        images[key] = snapshot.data()?.dataUrl ?? "";
      })
    );
    return images;
  };

  useEffect(() => {
    if (!user) return;
    let isActive = true;

    const fetchStudentNames = async () => {
      const snapshot = await getDocs(
        collection(db, "users", user.uid, "students")
      );
      return snapshot.docs
        .map((studentDoc) => studentDoc.data())
        .filter((student) => !student.isWithdrawn)
        .sort(
          (a, b) =>
            compareGrade(a, b) ||
            `${a.lastNameKana ?? ""}${a.firstNameKana ?? ""}`.localeCompare(
              `${b.lastNameKana ?? ""}${b.firstNameKana ?? ""}`,
              "ja"
            )
        )
        .map((student) =>
          `${student.lastName ?? ""} ${student.firstName ?? ""}`.trim()
        );
    };

    const fetchRecitals = async () => {
      const snapshot = await getDocs(
        collection(db, "users", user.uid, "recitals")
      );
      const recitals = snapshot.docs
        .map((recitalDoc) => ({
          id: recitalDoc.id,
          updatedAt: recitalDoc.data().updatedAt?.toMillis() ?? 0,
          recital: toRecital(recitalDoc.data()),
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(({ id, recital }) => ({ id, recital }));
      const latest = recitals[0];
      const images = latest ? await loadImages(user.uid, latest.id) : null;
      return { recitals, images };
    };

    const load = async () => {
      // 片方が読めなくても、もう片方だけで作れるようにする
      const [studentsResult, recitalsResult] = await Promise.allSettled([
        fetchStudentNames(),
        fetchRecitals(),
      ]);
      if (!isActive) return;
      const names =
        studentsResult.status === "fulfilled" ? studentsResult.value : [];
      setStudentNames(names);

      if (
        studentsResult.status === "rejected" ||
        recitalsResult.status === "rejected"
      ) {
        setNotice({
          open: true,
          message:
            studentsResult.status === "rejected"
              ? "生徒の一覧を読み込めませんでした"
              : "保存したプログラムを読み込めませんでした",
          severity: "error",
        });
      }

      const loaded =
        recitalsResult.status === "fulfilled" ? recitalsResult.value : null;
      if (loaded) setSavedRecitals(loaded.recitals);
      const latest = loaded?.recitals[0];
      const nextDraft: Draft = latest
        ? { ...latest, images: loaded?.images ?? EMPTY_IMAGES }
        : { id: null, recital: createRecital(names), images: EMPTY_IMAGES };
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
    };
    load();
    return () => {
      isActive = false;
    };
  }, [user]);

  const hasUnsavedChanges = useMemo(
    () => !!draft && !!savedDraft && !isSameDraft(draft, savedDraft),
    [draft, savedDraft]
  );
  useLeaveGuard(hasUnsavedChanges);

  // 打っている文字が遅れないよう、プレビューの描き直しは後回しにする
  const previewDraft = useDeferredValue(draft);

  const changeRecital = (changes: Partial<Recital>) =>
    setDraft(
      (current) =>
        current && { ...current, recital: { ...current.recital, ...changes } }
    );

  const updateEntries = useCallback(
    (part: PartKey, update: (entries: ProgramEntry[]) => ProgramEntry[]) =>
      setDraft(
        (current) =>
          current && {
            ...current,
            recital: {
              ...current.recital,
              [part]: update(current.recital[part]),
            },
          }
      ),
    []
  );

  const confirmDiscard = async () =>
    !hasUnsavedChanges ||
    confirm({
      title: LEAVE_MESSAGE,
      confirmLabel: "離れる",
      cancelLabel: "とどまる",
    });

  const openNew = () =>
    openDraft({
      id: null,
      recital: createRecital(studentNames),
      images: EMPTY_IMAGES,
    });

  const handleSelect = async (index: number) => {
    const selected = savedRecitals[index - 1];
    if (!user || (selected?.id ?? null) === draft?.id) return;
    if (!(await confirmDiscard())) return;
    if (!selected) {
      openNew();
      return;
    }
    setBusy(true);
    try {
      openDraft({ ...selected, images: await loadImages(user.uid, selected.id) });
    } catch {
      showNotice("プログラムを読み込めませんでした", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!user || !draft || !savedDraft) return;
    if (!draft.recital.name.trim()) {
      showNotice("発表会名を入力してください", "error");
      return;
    }
    setBusy(true);
    try {
      const recitalsRef = collection(db, "users", user.uid, "recitals");
      const recitalRef = draft.id
        ? doc(recitalsRef, draft.id)
        : doc(recitalsRef);
      const batch = writeBatch(db);
      batch.set(recitalRef, {
        ...draft.recital,
        updatedAt: serverTimestamp(),
      });
      IMAGE_KEYS.forEach((key) => {
        if (draft.images[key] === savedDraft.images[key]) return;
        const imageRef = doc(recitalRef, "images", key);
        if (draft.images[key]) {
          batch.set(imageRef, { dataUrl: draft.images[key] });
        } else {
          batch.delete(imageRef);
        }
      });
      await batch.commit();

      const saved = { ...draft, id: recitalRef.id };
      // 保存を待つあいだに打った文字は残し、id だけ付ける
      setDraft((current) => current && { ...current, id: saved.id });
      setSavedDraft(saved);
      setSavedRecitals((current) => [
        { id: saved.id, recital: saved.recital },
        ...current.filter((item) => item.id !== saved.id),
      ]);
      showNotice("保存しました");
    } catch {
      showNotice(
        "保存できませんでした。通信を確かめて、もう一度押してください",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !draft?.id) return;
    const recitalId = draft.id;
    const confirmed = await confirm({
      title: `「${savedDraft?.recital.name}」を削除しますか？`,
      message: "曲目と画像が消え、元に戻せません。",
      confirmLabel: "削除",
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const recitalRef = doc(db, "users", user.uid, "recitals", recitalId);
      const batch = writeBatch(db);
      IMAGE_KEYS.forEach((key) => batch.delete(doc(recitalRef, "images", key)));
      batch.delete(recitalRef);
      await batch.commit();
      setSavedRecitals((current) =>
        current.filter((item) => item.id !== recitalId)
      );
      openNew();
      showNotice("削除しました");
    } catch {
      showNotice("削除できませんでした", "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    if (!draft) return;
    const incompleteCount =
      countIncomplete(draft.recital.solo) + countIncomplete(draft.recital.duet);
    if (incompleteCount > 0) {
      const confirmed = await confirm({
        title: `名前か曲名が空の行が${incompleteCount}つあります`,
        message: "このまま PDF にしますか？",
        confirmLabel: "このまま進む",
      });
      if (!confirmed) return;
    }
    const originalTitle = document.title;
    document.title = `${draft.recital.name}_プログラム`;
    window.print();
    document.title = originalTitle;
  };

  if (!draft) {
    return (
      <Box sx={{ width: "100%" }}>
        <Panel sx={{ display: "grid" }}>
          <CardTitle label="プログラム作成" />
          <LoadingBlock />
        </Panel>
      </Box>
    );
  }

  const { recital, images } = draft;
  const missingNames = studentNames.filter(
    (name) =>
      !recital.solo.some((entry) =>
        entry.performers.some((performer) => performer.name === name)
      )
  );

  return (
    <Box sx={{ width: "100%" }}>
      <Panel sx={{ display: "grid" }}>
        <CardTitle label="プログラム作成" />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
            rowGap: 2,
            columnGap: 3,
          }}
        >
          <CustomPulldown
            label="開くプログラム"
            name="recital"
            value={savedRecitals.findIndex((item) => item.id === draft.id) + 1}
            disabled={busy}
            options={[
              { id: 0, name: "新規作成" },
              ...savedRecitals.map((item, index) => ({
                id: index + 1,
                name: item.recital.name,
              })),
            ]}
            onChange={handleSelect}
          />
          <CustomTextField
            label="発表会名"
            name="recitalName"
            value={recital.name}
            onChange={(e) => changeRecital({ name: e.target.value })}
          />
        </Box>
      </Panel>

      <Panel>
        <CardTitle label="第1部 ソロ" />
        <EntryList
          part="solo"
          entries={recital.solo}
          studentNames={studentNames}
          emptyMessage="ソロの曲がありません"
          onUpdate={updateEntries}
        />
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", marginTop: 2 }}>
          <SubBtn
            label="行を追加"
            startIcon={<AddRoundedIcon />}
            onClick={() =>
              updateEntries("solo", (entries) => [...entries, createEntry([""])])
            }
          />
          {missingNames.length > 0 && (
            <SubBtn
              label={`入っていない生徒を追加（${missingNames.length}人）`}
              onClick={() =>
                updateEntries("solo", (entries) => [
                  ...entries,
                  ...missingNames.map((name) => createEntry([name])),
                ])
              }
            />
          )}
        </Box>
      </Panel>

      <Panel>
        <CardTitle label="第2部 連弾" />
        <EntryList
          part="duet"
          entries={recital.duet}
          studentNames={studentNames}
          emptyMessage="連弾の曲がありません"
          onUpdate={updateEntries}
        />
        <Box sx={{ marginTop: 2 }}>
          <SubBtn
            label="行を追加"
            startIcon={<AddRoundedIcon />}
            onClick={() =>
              updateEntries("duet", (entries) => [
                ...entries,
                createEntry(["", ""]),
              ])
            }
          />
        </Box>
      </Panel>

      <Panel>
        <CardTitle label="表紙と背景" />
        <Typography sx={NOTE_SX}>
          Canva などで作った A4 縦か A5 縦の画像（PNG・JPG）を登録できます。
          背景は、飾りだけで文字のないものを選んでください。
        </Typography>
        <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
          {IMAGE_KEYS.map((key) => (
            <ImageField
              key={key}
              label={IMAGE_LABELS[key]}
              value={images[key]}
              onChange={(dataUrl) =>
                setDraft(
                  (current) =>
                    current && {
                      ...current,
                      images: { ...current.images, [key]: dataUrl },
                    }
                )
              }
            />
          ))}
        </Box>
        <Divider sx={{ marginY: 3 }} />
        <SectionTitle label="曲目のまわりの余白（飾りと文字が重なるときに広げてください）" />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 160px))",
            gap: { xs: 1, sm: 2 },
            // 選択欄の最小幅が効くと、スマホで隣の欄に重なる
            "& > *": { minWidth: 0 },
          }}
        >
          <CustomPulldown
            label="上"
            name="marginTop"
            value={recital.marginTop}
            options={MARGIN_OPTIONS}
            onChange={(marginTop) => changeRecital({ marginTop })}
          />
          <CustomPulldown
            label="下"
            name="marginBottom"
            value={recital.marginBottom}
            options={MARGIN_OPTIONS}
            onChange={(marginBottom) => changeRecital({ marginBottom })}
          />
          <CustomPulldown
            label="左右"
            name="marginSide"
            value={recital.marginSide}
            options={MARGIN_OPTIONS.filter((option) => option.id <= 25)}
            onChange={(marginSide) => changeRecital({ marginSide })}
          />
        </Box>
        <SubBtn
          label="推奨に戻す"
          startIcon={<RestartAltRoundedIcon />}
          disabled={
            recital.marginTop === DEFAULT_MARGINS.marginTop &&
            recital.marginBottom === DEFAULT_MARGINS.marginBottom &&
            recital.marginSide === DEFAULT_MARGINS.marginSide
          }
          sx={{ marginTop: 2 }}
          onClick={() => changeRecital(DEFAULT_MARGINS)}
        />
      </Panel>

      <Panel>
        <CardTitle label="プレビュー" />
        {previewDraft && (
          <ProgramSheets
            recital={previewDraft.recital}
            images={previewDraft.images}
          />
        )}
        <Typography sx={{ ...NOTE_SX, marginTop: 2, marginBottom: 0 }}>
          ※
          印刷するときは、両面印刷の「短辺とじ」と「実際のサイズ（100%）」を選んでください。
          <br />※
          挟む紙があるときは3ページ目からです。半分に切ると2部できるので、部数の半分だけ刷ってください。
        </Typography>
      </Panel>

      <PageActions
        deleteButton={
          draft.id && (
            <DeleteBtn label="削除" disabled={busy} onClick={handleDelete} />
          )
        }
      >
        <SubBtn
          label="PDFをダウンロード"
          sx={{ width: 220 }}
          onClick={handlePrint}
        />
        <MainBtn
          label={busy ? "処理中..." : "保存"}
          disabled={busy}
          sx={{ width: 160 }}
          onClick={handleSave}
        />
      </PageActions>
      <Notice
        {...notice}
        onClose={() => setNotice((current) => ({ ...current, open: false }))}
      />
    </Box>
  );
}
