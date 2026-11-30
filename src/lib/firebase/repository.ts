import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch, type Timestamp } from "firebase/firestore";
import {
  byOrder,
  docToPreset,
  docToTemplate,
  presetToDoc,
  templateToDoc,
  type PresetDoc,
  type TemplateDoc,
} from "../catalog/mapping";
import type { CatalogRepository } from "../catalog/types";
import { describeError, firestore } from "./client";

/**
 * repository ที่อ่าน/เขียน Firestore (ไม่มีการล็อกอิน ใครเปิดแอปก็อ่าน/เขียนได้)
 * collections: presets (ขนาดกรอบ), templates (เทมเพลต)
 */
export function createFirebaseRepository(): CatalogRepository {
  return {
    /** ฟัง presets และ templates แบบเรียลไทม์ */
    subscribe({ onData, onError }) {
      const unsubPresets = onSnapshot(
        collection(firestore(), "presets"),
        { includeMetadataChanges: true },
        (snap) => {
          const presets = snap.docs
            .map((d) => {
              const data = d.data() as Partial<PresetDoc> & { updatedAt?: Timestamp };
              return docToPreset(d.id, data, data.updatedAt?.toMillis?.());
            })
            .sort(byOrder);
          onData({ presets, fromCache: snap.metadata.fromCache, pendingWrites: snap.metadata.hasPendingWrites });
        },
        (e) => onError(describeError(e)),
      );

      const unsubTemplates = onSnapshot(
        collection(firestore(), "templates"),
        { includeMetadataChanges: true },
        (snap) => {
          const templates = snap.docs.map((d) => docToTemplate(d.id, d.data() as Partial<TemplateDoc>)).sort(byOrder);
          onData({ templates, fromCache: snap.metadata.fromCache, pendingWrites: snap.metadata.hasPendingWrites });
        },
        (e) => onError(describeError(e)),
      );

      return () => {
        unsubPresets();
        unsubTemplates();
      };
    },

    /** เพิ่มหรือแก้ไขขนาด (setDoc ทับทั้งเอกสาร) */
    async savePreset(p) {
      await setDoc(doc(firestore(), "presets", p.id), { ...presetToDoc(p), updatedAt: serverTimestamp() });
    },

    /** ลบขนาด */
    async deletePreset(id) {
      await deleteDoc(doc(firestore(), "presets", id));
    },

    /** เขียน order ใหม่ทุกอันในการเขียนรอบเดียว จะไม่มีจังหวะที่ลำดับครึ่งเก่าครึ่งใหม่ */
    async reorderPresets(ids) {
      const batch = writeBatch(firestore());
      ids.forEach((id, i) => batch.update(doc(firestore(), "presets", id), { order: i + 1 }));
      await batch.commit();
    },

    /** เพิ่มหรือแก้ไขเทมเพลต */
    async saveTemplate(t) {
      await setDoc(doc(firestore(), "templates", t.id), { ...templateToDoc(t), updatedAt: serverTimestamp() });
    },

    /** ลบเทมเพลต */
    async deleteTemplate(id) {
      await deleteDoc(doc(firestore(), "templates", id));
    },
  };
}
