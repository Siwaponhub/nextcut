"use client";

import { useEffect } from "react";
import { useProjectPersistence } from "@/hooks/useProjectPersistence";
import { useCatalog } from "@/store/catalogStore";
import { useDialog } from "@/store/dialogStore";
import { MQ_SIDE, useMediaQuery } from "@/hooks/useMediaQuery";
import { selectCurrentPage, selectSelectedFrame, useEditor } from "@/store/editorStore";
import { usePrefs } from "@/store/prefsStore";
import { Icon } from "../ui/Icon";
import { ToastHost } from "../ui/Feedback";
import { ExportDialog } from "./dialogs/ExportDialog";
import {
  ApplyTemplateDialog,
  ClearPageDialog,
  DeletePageDialog,
  SaveTemplateDialog,
  SheetSettingsDialog,
  StartOverDialog,
} from "./dialogs/SheetDialogs";
import { ExportPanel } from "./panels/ExportPanel";
import { FrameActionsPanel, SizeShapePanel } from "./panels/FramePanels";
import { LayoutPanel } from "./panels/LayoutPanel";
import { PhotoAdjustPanel, PhotoHomePanel } from "./panels/PhotoPanels";
import { PreviewOverlay } from "./PreviewOverlay";
import { SheetStage } from "./SheetStage";
import { TopBar } from "./TopBar";
import s from "./editor.module.css";

/** แผงเครื่องมือ: เลือกเนื้อหาตามขั้นตอนและกรอบที่เลือก */
function ToolPanel() {
  const step = useEditor((st) => st.step);
  const framePanel = useEditor((st) => st.framePanel);
  const selected = useEditor(selectSelectedFrame);

  if (step === "export") return <ExportPanel />;
  if (step === "photo") return selected?.imageId ? <PhotoAdjustPanel frame={selected} /> : <PhotoHomePanel />;
  if (selected) return framePanel === "size" ? <SizeShapePanel frame={selected} /> : <FrameActionsPanel frame={selected} />;
  return <LayoutPanel />;
}

/** แผงเครื่องมือที่ย่อได้ (จำสถานะไว้ในเครื่อง) ย่อแล้วแผ่นกระดาษขยายเต็มพื้นที่ */
function ToolDock() {
  const collapsed = usePrefs((p) => p.panelCollapsed);
  const setCollapsed = usePrefs((p) => p.setPanelCollapsed);
  const side = useMediaQuery(MQ_SIDE);
  const icon = side ? (collapsed ? "chev-l" : "chev-r") : collapsed ? "chev-u" : "chev-d";
  const label = collapsed ? "แสดงเครื่องมือ" : "ย่อเครื่องมือ";

  return (
    <aside className={[s.panel, collapsed && s.panelCollapsed].filter(Boolean).join(" ")} aria-label="เครื่องมือ">
      <button
        type="button"
        className={s.panelToggle}
        aria-expanded={!collapsed}
        aria-label={label}
        title={label}
        onClick={() => setCollapsed(!collapsed)}
      >
        <Icon name={icon} />
        <span>{label}</span>
      </button>
      {!collapsed && <ToolPanel />}
    </aside>
  );
}

/** แสดงหน้าต่างโต้ตอบที่เปิดอยู่ */
function DialogHost() {
  const dialog = useDialog((d) => d.dialog);
  if (!dialog) return null;
  switch (dialog.kind) {
    case "sheet":
      return <SheetSettingsDialog />;
    case "applyTemplate":
      return <ApplyTemplateDialog templateId={dialog.templateId} />;
    case "saveTemplate":
      return <SaveTemplateDialog />;
    case "deletePage":
      return <DeletePageDialog />;
    case "clearPage":
      return <ClearPageDialog />;
    case "startOver":
      return <StartOverDialog />;
    case "preview":
      return <PreviewOverlay />;
    case "export":
      return <ExportDialog format={dialog.format} />;
  }
}

/**
 * ใช้เทมเพลตที่เลือกมาจากหน้าจัดการ
 * แผ่นว่างใช้ได้ทันที แผ่นที่มีกรอบแล้วเปิดหน้าต่างถามก่อน
 */
function usePendingTemplate() {
  const hydrated = useEditor((st) => st.hydrated);
  const pendingId = useEditor((st) => st.pendingTemplateId);
  const templates = useCatalog((c) => c.templates);

  useEffect(() => {
    if (!hydrated || !pendingId) return;
    const editor = useEditor.getState();
    const t = templates.find((x) => x.id === pendingId);
    editor.setPendingTemplate(null);
    if (!t) return;
    editor.setStep("layout");
    if (!selectCurrentPage(editor).frames.length) editor.applyTemplate(t, "replace");
    else useDialog.getState().open({ kind: "applyTemplate", templateId: t.id });
  }, [hydrated, pendingId, templates]);
}

/** หน้าจัดวาง: แถบบน + แผ่นกระดาษ + แผงเครื่องมือ */
export default function EditorApp() {
  useProjectPersistence();
  usePendingTemplate();
  useEffect(() => useCatalog.getState().init(), []);
  const hydrated = useEditor((st) => st.hydrated);

  if (!hydrated) return <div className={s.loading}>กำลังเปิดงานล่าสุด…</div>;

  return (
    <div className={s.app}>
      <TopBar />
      <div className={s.main}>
        <SheetStage />
        <ToolDock />
      </div>
      <DialogHost />
      <ToastHost />
    </div>
  );
}
