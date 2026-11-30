"use client";

import { useState } from "react";
import type { Orientation, PaperSize, TemplateCategory, ThemeChoice } from "@/types";
import {
  BACKGROUNDS,
  PAPER_MAX_MM,
  PAPER_MIN_MM,
  PAPER_PRESETS,
  TEMPLATE_CATEGORY_LABEL,
  paperOf,
  paperPreset,
  sheetFromSize,
  sheetSize,
} from "@/lib/constants";
import { formatSize } from "@/lib/units";
import { createId } from "@/lib/id";
import { useTheme } from "@/hooks/useTheme";
import { useCatalog } from "@/store/catalogStore";
import { useDialog } from "@/store/dialogStore";
import { selectCurrentPage, useEditor } from "@/store/editorStore";
import { layoutSettings, usePrefs } from "@/store/prefsStore";
import { toast } from "@/store/toastStore";
import { TemplateThumb } from "../../shared/Thumbs";
import { Button } from "../../ui/Button";
import { Dialog, Toggle } from "../../ui/Feedback";
import { Icon } from "../../ui/Icon";
import { NumberField } from "../../ui/NumberField";
import { Chip, Segmented } from "../../ui/Segmented";
import s from "../editor.module.css";

/** เลือกขนาดกระดาษของแผ่นปัจจุบัน: ขนาดสำเร็จรูป หรือกำหนดกว้าง×สูงเอง */
function PaperPicker() {
  const page = useEditor(selectCurrentPage);
  const setPaper = useEditor((st) => st.setPaper);
  const unit = usePrefs((p) => p.unit);
  const preset = paperPreset(paperOf(page));
  const [custom, setCustom] = useState(!preset);
  const { w, h } = sheetSize(page);

  /** เปลี่ยนขนาด แล้วเตือนถ้ามีกรอบล้นขอบ */
  const apply = (paper: PaperSize, orientation?: Orientation) => {
    setPaper(paper, orientation);
    const next = selectCurrentPage(useEditor.getState());
    const size = sheetSize(next);
    const over = next.frames.filter((f) => f.xMm + f.wMm > size.w + 1e-6 || f.yMm + f.hMm > size.h + 1e-6).length;
    if (over) toast(`${over} กรอบล้นขอบ · กด "จัดเรียงอัตโนมัติ" เพื่อจัดใหม่`);
  };

  /** แก้ความกว้างหรือสูงที่เห็น (ถ้ากว้างเกินสูง จะกลายเป็นแนวนอน) */
  const applySize = (nw: number, nh: number) => {
    const sheet = sheetFromSize(nw, nh);
    apply(sheet.paper, sheet.orientation);
  };

  return (
    <>
      <p className={s.sectionLabel}>ขนาดกระดาษ</p>
      <div className={s.wrapRow}>
        {PAPER_PRESETS.map((p) => (
          <Chip
            key={p.id}
            className={s.presetChip}
            selected={!custom && preset?.id === p.id}
            onClick={() => {
              setCustom(false);
              apply(p.paper);
            }}
          >
            <span className={s.chipText}>
              <span>{p.label}</span>
              <small>{p.note}</small>
            </span>
          </Chip>
        ))}
        <Chip className={s.presetChip} selected={custom} onClick={() => setCustom(true)}>
          <span className={s.chipText}>
            <span>กำหนดเอง</span>
            <small>{custom ? formatSize(w, h, unit) : "ใส่กว้าง × สูง"}</small>
          </span>
        </Chip>
      </div>
      {custom && (
        <div className={s.fields}>
          <NumberField
            label="กว้าง"
            unit={unit}
            valueMm={w}
            minMm={PAPER_MIN_MM}
            maxMm={PAPER_MAX_MM}
            onChange={(nw) => applySize(nw, h)}
          />
          <NumberField
            label="สูง"
            unit={unit}
            valueMm={h}
            minMm={PAPER_MIN_MM}
            maxMm={PAPER_MAX_MM}
            onChange={(nh) => applySize(w, nh)}
          />
        </div>
      )}
    </>
  );
}

/** ตั้งค่าแผ่น: ขนาดและแนวกระดาษ สีพื้นหลัง หน่วย ขอบ ระยะห่าง เส้นตัด ธีม และเครื่องมือของแผ่น */
export function SheetSettingsDialog() {
  const close = useDialog((d) => d.close);
  const open = useDialog((d) => d.open);
  const page = useEditor(selectCurrentPage);
  const pageIndex = useEditor((st) => st.pageIndex);
  const pageCount = useEditor((st) => st.pages.length);
  const editor = useEditor();
  const prefs = usePrefs();
  const { choice, setTheme } = useTheme();

  return (
    <Dialog title={`ตั้งค่าแผ่นที่ ${pageIndex + 1}`} subtitle="มีผลกับการวางกรอบและการพิมพ์" onClose={close}>
      <PaperPicker />
      <p className={s.sectionLabel}>แนวกระดาษ</p>
      <Segmented<Orientation>
        label="แนวกระดาษ"
        value={page.orientation}
        onChange={editor.setOrientation}
        options={[
          { value: "portrait", label: "แนวตั้ง", icon: <Icon name="portrait" /> },
          { value: "landscape", label: "แนวนอน", icon: <Icon name="landscape" /> },
        ]}
      />
      <p className={s.sectionLabel}>สีพื้นหลัง</p>
      <div className={s.wrapRow}>
        {BACKGROUNDS.map((b) => (
          <button
            key={b.color}
            type="button"
            className={s.swatch}
            aria-pressed={page.background === b.color}
            onClick={() => editor.setBackground(b.color)}
          >
            <span style={{ background: b.color }} />
            {b.label}
          </button>
        ))}
      </div>
      <div className={s.inline}>
        <span className={s.grow} style={{ fontSize: "var(--fs-s)", color: "var(--fg-2)" }}>
          หน่วยที่แสดง
        </span>
        <Segmented
          label="หน่วย"
          fit
          value={prefs.unit}
          onChange={prefs.setUnit}
          options={[
            { value: "cm", label: "ซม." },
            { value: "in", label: "นิ้ว" },
          ]}
        />
      </div>
      <div className={s.fields}>
        <NumberField label="ขอบ" unit={prefs.unit} valueMm={prefs.marginMm} minMm={0} maxMm={15} onChange={prefs.setMargin} />
        <NumberField label="ระยะห่าง" unit={prefs.unit} valueMm={prefs.gapMm} minMm={0} maxMm={10} onChange={prefs.setGap} />
      </div>
      <Toggle label="เส้นตัดตอนพิมพ์" checked={prefs.cutLines} onChange={prefs.setCutLines} />
      <p className={s.sectionLabel}>ธีมแอป</p>
      <Segmented<ThemeChoice>
        label="ธีม"
        value={choice}
        onChange={setTheme}
        options={[
          { value: "light", label: "สว่าง" },
          { value: "dark", label: "มืด" },
          { value: "system", label: "ตามระบบ" },
        ]}
      />
      <div className={s.grid3}>
        <Button
          icon="grid"
          onClick={() => {
            if (!page.frames.length) return toast("แผ่นนี้ยังไม่มีกรอบ");
            const added = editor.arrange(layoutSettings());
            close();
            toast(added ? `จัดเรียงแล้ว · ย้ายกรอบที่ไม่พอไปแผ่นใหม่ ${added} แผ่น` : "จัดเรียงแล้ว");
          }}
        >
          จัดเรียงอัตโนมัติ
        </Button>
        <Button
          icon="template"
          onClick={() => (page.frames.length ? open({ kind: "saveTemplate" }) : toast("แผ่นนี้ยังไม่มีกรอบ"))}
        >
          บันทึกเป็นเทมเพลต
        </Button>
        <Button
          icon="photo"
          onClick={() => {
            editor.fullSheetFrame();
            close();
            toast("กรอบเต็มแผ่นแล้ว · ใส่รูป 4×6 จากแอปแต่งรูปได้พอดี");
          }}
        >
          รูปเต็มแผ่น (ไม่เว้นขอบ)
        </Button>
        <Button
          icon="copy-plus"
          onClick={() => {
            editor.duplicatePage();
            close();
            toast(`ทำซ้ำเป็นแผ่นที่ ${pageIndex + 2} แล้ว`);
          }}
        >
          ทำซ้ำแผ่นนี้
        </Button>
        <Button icon="eraser" disabled={!page.frames.length} onClick={() => open({ kind: "clearPage" })}>
          ล้างทั้งแผ่น
        </Button>
        <Button icon="restart" onClick={() => open({ kind: "startOver" })}>
          เริ่มงานใหม่
        </Button>
        <Button icon="trash" variant="danger" disabled={pageCount < 2} onClick={() => open({ kind: "deletePage" })}>
          ลบแผ่นนี้
        </Button>
      </div>
    </Dialog>
  );
}

/** ยืนยันการล้างทั้งแผ่น: เอากรอบและรูปออก คงขนาดกระดาษ แนว และพื้นหลังไว้ (กดย้อนกลับได้) */
export function ClearPageDialog() {
  const close = useDialog((d) => d.close);
  const pageIndex = useEditor((st) => st.pageIndex);
  const page = useEditor(selectCurrentPage);
  const clearPage = useEditor((st) => st.clearPage);
  const photos = page.frames.filter((f) => f.imageId).length;
  return (
    <Dialog
      title={`ล้างแผ่นที่ ${pageIndex + 1}?`}
      subtitle={`กรอบ ${page.frames.length} กรอบ${photos ? ` และรูป ${photos} รูป` : ""}จะหายไป กดย้อนกลับได้`}
      onClose={close}
    >
      <p className={s.text}>ขนาดกระดาษ แนว และสีพื้นหลังยังเหมือนเดิม เทมเพลตที่บันทึกไว้ไม่ถูกลบ</p>
      <div className={s.row}>
        <Button onClick={close}>ยกเลิก</Button>
        <Button
          variant="danger"
          icon="eraser"
          onClick={() => {
            clearPage();
            close();
            toast("ล้างแผ่นแล้ว · กดย้อนกลับได้");
          }}
        >
          ล้างทั้งแผ่น
        </Button>
      </div>
    </Dialog>
  );
}

/** ยืนยันการเริ่มงานใหม่: ล้างทุกแผ่นให้เหลือแผ่นว่างแผ่นเดียว (กดย้อนกลับได้) */
export function StartOverDialog() {
  const close = useDialog((d) => d.close);
  const pages = useEditor((st) => st.pages);
  const startOver = useEditor((st) => st.startOver);
  const frames = pages.reduce((n, p) => n + p.frames.length, 0);
  return (
    <Dialog
      title="เริ่มงานใหม่?"
      subtitle={`ทุกแผ่น (${pages.length} แผ่น · ${frames} กรอบ) จะถูกล้าง เหลือแผ่นว่าง 1 แผ่น กดย้อนกลับได้`}
      onClose={close}
    >
      <p className={s.text}>แผ่นใหม่ใช้ขนาดกระดาษ แนว และสีพื้นหลังเดียวกับแผ่นที่เปิดอยู่ เทมเพลตที่บันทึกไว้ไม่ถูกลบ</p>
      <div className={s.row}>
        <Button onClick={close}>ยกเลิก</Button>
        <Button
          variant="danger"
          icon="restart"
          onClick={() => {
            startOver();
            close();
            toast("เริ่มงานใหม่แล้ว · กดย้อนกลับได้");
          }}
        >
          เริ่มงานใหม่
        </Button>
      </div>
    </Dialog>
  );
}

/** ถามว่าจะใช้เทมเพลตแทนที่แผ่นนี้ หรือเพิ่มเป็นแผ่นใหม่ */
export function ApplyTemplateDialog({ templateId }: { templateId: string }) {
  const close = useDialog((d) => d.close);
  const templates = useCatalog((c) => c.templates);
  const page = useEditor(selectCurrentPage);
  const pageIndex = useEditor((st) => st.pageIndex);
  const applyTemplate = useEditor((st) => st.applyTemplate);
  const t = templates.find((x) => x.id === templateId);
  if (!t) return null;

  /** ใช้เทมเพลตแล้วปิดหน้าต่าง */
  const apply = (mode: "replace" | "new") => {
    applyTemplate(t, mode);
    close();
    toast(`ใช้เทมเพลต "${t.name}" · ขั้นต่อไป ใส่รูป`);
  };

  return (
    <Dialog
      title={`ใช้เทมเพลต "${t.name}"`}
      subtitle={`${t.slots.length} กรอบ · ${t.orientation === "portrait" ? "แนวตั้ง" : "แนวนอน"}`}
      onClose={close}
    >
      <div className={s.tplPreview}>
        <TemplateThumb template={t} className={s.thumb} />
      </div>
      <p className={s.text}>
        แผ่นที่ {pageIndex + 1} มีกรอบอยู่แล้ว {page.frames.length} กรอบ จะเพิ่มเป็นแผ่นใหม่ หรือแทนที่แผ่นนี้
      </p>
      <div className={s.row}>
        <Button icon="page-plus" onClick={() => apply("new")}>
          เพิ่มเป็นแผ่นใหม่
        </Button>
        <Button variant="primary" onClick={() => apply("replace")}>
          แทนที่แผ่นนี้
        </Button>
      </div>
    </Dialog>
  );
}

/** บันทึกแผ่นปัจจุบันเป็นเทมเพลตลง Firestore ให้ทุกเครื่องเห็น */
export function SaveTemplateDialog() {
  const close = useDialog((d) => d.close);
  const page = useEditor(selectCurrentPage);
  const { saveTemplate, templates } = useCatalog();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<TemplateCategory>("gift");
  const [error, setError] = useState("");

  /** ตรวจชื่อแล้วบันทึก */
  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError("ตั้งชื่อเทมเพลตก่อน");
    if (trimmed.length > 40) return setError("ชื่อยาวเกิน 40 ตัวอักษร");
    try {
      await saveTemplate({
        id: createId("t_"),
        name: trimmed,
        category,
        orientation: page.orientation,
        ...(page.paper ? { paper: page.paper } : {}),
        background: page.background,
        slots: page.frames.map((f) => ({ shape: f.shape, wMm: f.wMm, hMm: f.hMm, heart: f.heart, xMm: f.xMm, yMm: f.yMm })),
        order: templates.length + 1,
        active: true,
      });
      close();
      toast("บันทึกแล้ว ทุกเครื่องจะเห็นเทมเพลตนี้");
    } catch {
      setError("บันทึกไม่สำเร็จ ตรวจการเชื่อม Firebase แล้วลองใหม่");
    }
  };

  return (
    <Dialog
      title="บันทึกเป็นเทมเพลต"
      subtitle={`${page.frames.length} กรอบ · เก็บตำแหน่งกรอบ ไม่เก็บรูป`}
      onClose={close}
    >
      <label className={s.sectionLabel} htmlFor="tpl-name">
        ชื่อเทมเพลต
      </label>
      <input
        id="tpl-name"
        className={s.textInput}
        placeholder="รูปติดบัตรผสม"
        value={name}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setName(e.target.value);
          setError("");
        }}
      />
      {error && <p style={{ margin: 0, color: "var(--danger)", fontSize: "var(--fs-s)" }}>{error}</p>}
      <p className={s.sectionLabel}>หมวด</p>
      <div className={s.wrapRow}>
        {(Object.keys(TEMPLATE_CATEGORY_LABEL) as TemplateCategory[]).map((c) => (
          <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>
            {TEMPLATE_CATEGORY_LABEL[c]}
          </Chip>
        ))}
      </div>
      <div className={s.row}>
        <Button onClick={close}>ยกเลิก</Button>
        <Button variant="primary" onClick={save}>
          บันทึก
        </Button>
      </div>
    </Dialog>
  );
}

/** ยืนยันการลบแผ่น (กดย้อนกลับได้) */
export function DeletePageDialog() {
  const close = useDialog((d) => d.close);
  const pageIndex = useEditor((st) => st.pageIndex);
  const frames = useEditor((st) => selectCurrentPage(st).frames.length);
  const deletePage = useEditor((st) => st.deletePage);
  return (
    <Dialog title={`ลบแผ่นที่ ${pageIndex + 1}?`} subtitle={`${frames} กรอบในแผ่นนี้จะหายไป กดย้อนกลับได้`} onClose={close}>
      <div className={s.row}>
        <Button onClick={close}>ยกเลิก</Button>
        <Button
          variant="danger"
          onClick={() => {
            deletePage();
            close();
            toast("ลบแผ่นแล้ว");
          }}
        >
          ลบแผ่น
        </Button>
      </div>
    </Dialog>
  );
}
