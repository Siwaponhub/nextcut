"use client";

import type { PhotoMap } from "../canvas/draw";
import type { Item } from "../model/types";
import { displayItems, sameGroup } from "../model/linked";
import { ItemThumb } from "./ItemThumb";
import { CatMascot } from "./CatMascot";
import { Icon } from "./icons";
import s from "./panel.module.css";

/**
 * รายการชิ้นบนบอร์ดทั้งหมด เรียงจากชั้นบนสุด (PHOTOBOOTH_PLAN.md ข้อ 13)
 * ใช้เลือกชิ้นที่เล็กหรือถูกบังจนแตะบนบอร์ดไม่โดน
 */
export function LayersPanel({
  items,
  names,
  photos,
  selectedId,
  onSelect,
  onClose,
}: {
  items: Item[];
  names: Map<string, string>;
  photos: PhotoMap;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  // ชิ้นที่ผูกกันทุกใบ (แบบตัดแบ่ง) แสดงแถวเดียว + ×จำนวน
  const rows = displayItems(items).reverse();
  return (
    <section className={s.panel} aria-label="ชิ้นบนบอร์ด">
      <div className={s.head}>
        <span className={s.title}>ชิ้นบนบอร์ด ({items.length})</span>
        <button type="button" className={`${s.chip} ${s.iconChip}`} onClick={onClose} aria-label="ปิด" title="ปิด">
          <Icon name="close" />
        </button>
      </div>
      <p className={s.sub}>เรียงจากชั้นบนสุด แตะเพื่อเลือก ชิ้นเล็กหรือถูกบังก็เลือกได้</p>
      {rows.length === 0 ? (
        <div className={s.emptyState}>
          <CatMascot mood="sleep" size={64} />
          <p className={s.sub}>ยังไม่มีชิ้นบนบอร์ด · กด “ของแต่ง” เพื่อเริ่มแปะ</p>
        </div>
      ) : (
        <ul className={s.layerList}>
          {rows.map(({ it, layer, count }) => (
            <li key={it.id}>
              <button type="button" className={s.layerRow} aria-current={sameGroup(items, selectedId, it.id) || undefined} onClick={() => onSelect(it.id)}>
                <span className={s.layerThumb}>
                  <ItemThumb item={it} photos={photos} size={40} />
                </span>
                <span className={s.layerText}>
                  <b>
                    {names.get(it.id)}
                    {count > 1 && <span className={s.linkBadge}> ×{count}</span>}
                  </b>
                  <span>
                    ชั้นที่ {layer} · ขนาด {Math.round(it.s * 100)}%
                  </span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** แถบรูปย่อทุกชิ้นเหนือแพด: สลับไปปรับชิ้นอื่นโดยไม่ต้องแตะบอร์ด */
export function ThumbStrip({
  items,
  names,
  photos,
  selectedId,
  onSelect,
  onAll,
}: {
  items: Item[];
  names: Map<string, string>;
  photos: PhotoMap;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAll: () => void;
}) {
  return (
    <div className={s.strip} role="group" aria-label="สลับชิ้น">
      {displayItems(items)
        .reverse()
        .map(({ it }) => (
        <button key={it.id} type="button" className={s.stripThumb} aria-pressed={sameGroup(items, selectedId, it.id)} aria-label={names.get(it.id)} onClick={() => onSelect(it.id)}>
          <ItemThumb item={it} photos={photos} size={30} />
        </button>
      ))}
      <button type="button" className={s.stripAll} onClick={onAll} aria-label="ชิ้นทั้งหมด" title="ชิ้นทั้งหมด">
        <Icon name="layers" />
      </button>
    </div>
  );
}
