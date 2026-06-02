import { DEFAULT_HOTSPOT_PATH } from '../types/project';
import { HOTSPOT_SHAPE_LABELS, normalizeHotspotPath } from '../lib/hotspotShapeRuntime';
import { useProjectStore } from '../store/useProjectStore';
import type { HotspotPoint, HotspotShape } from '../types/project';

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

interface HotspotShapeEditorProps {
  shape?: HotspotShape;
  hotspotPath?: HotspotPoint[];
  hitMask?: string;
  onChange: (patch: { shape?: HotspotShape; hotspotPath?: HotspotPoint[]; hitMask?: string }) => void;
}

export default function HotspotShapeEditor({ shape = 'rect', hotspotPath, hitMask, onChange }: HotspotShapeEditorProps) {
  const imageFiles = useProjectStore((s) => s.assets.images);
  const pathPoints = normalizeHotspotPath(hotspotPath);

  return (
    <div className="hotspot-shape-editor">
      <Field label="热区形状">
        <select value={shape} onChange={(e) => onChange({ shape: e.target.value as HotspotShape })}>
          {(Object.keys(HOTSPOT_SHAPE_LABELS) as HotspotShape[]).map((key) => (
            <option key={key} value={key}>
              {HOTSPOT_SHAPE_LABELS[key]}
            </option>
          ))}
        </select>
      </Field>

      {shape === 'mask' && (
        <Field label="Alpha 蒙版">
          <select value={hitMask ?? ''} onChange={(e) => onChange({ hitMask: e.target.value })}>
            <option value="">— 选择 PNG 蒙版 —</option>
            {imageFiles.map((file) => (
              <option key={file} value={file}>
                {file}
              </option>
            ))}
          </select>
        </Field>
      )}

      {shape === 'path' && (
        <>
          <Field label="路径顶点">
            <span className="field-static">{pathPoints.length} 个顶点（在上方预览区拖拽调整）</span>
          </Field>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange({ hotspotPath: DEFAULT_HOTSPOT_PATH.map((p) => ({ ...p })) })}
          >
            重置为矩形路径
          </button>
        </>
      )}
    </div>
  );
}
