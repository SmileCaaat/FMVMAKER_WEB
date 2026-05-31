import { createPortal } from 'react-dom';

export interface EditorContextMenuState {
  screenX: number;
  screenY: number;
  nodeId: string | null;
}

export interface EditorContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  onClick: () => void;
}

interface EditorContextMenuProps {
  menu: EditorContextMenuState;
  items: EditorContextMenuItem[];
  onClose: () => void;
}

function clampPosition(x: number, y: number) {
  const width = 240;
  const height = 420;
  const padding = 8;
  return {
    left: Math.max(padding, Math.min(x, window.innerWidth - width - padding)),
    top: Math.max(padding, Math.min(y, window.innerHeight - height - padding)),
  };
}

export default function EditorContextMenu({ menu, items, onClose }: EditorContextMenuProps) {
  const pos = clampPosition(menu.screenX, menu.screenY);

  return createPortal(
    <>
      <button type="button" className="editor-context-backdrop" aria-label="关闭菜单" onClick={onClose} />
      <div
        className="editor-context-menu"
        style={{ left: pos.left, top: pos.top }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {items.map((item) =>
          item.separator ? (
            <div key={item.id} className="editor-context-separator" />
          ) : (
            <button
              key={item.id}
              type="button"
              className={`editor-context-item ${item.danger ? 'danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                item.onClick();
                onClose();
              }}
            >
              <span>{item.label}</span>
              {item.shortcut && <span className="editor-context-shortcut">{item.shortcut}</span>}
            </button>
          ),
        )}
      </div>
    </>,
    document.body,
  );
}
