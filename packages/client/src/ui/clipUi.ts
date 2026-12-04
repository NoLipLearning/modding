import { el } from './dom';

export type ClipMore = {
  copy?: () => void;
  share?: (() => void) | undefined;
  still?: () => void;
  title?: string;
};

export type ClipPanel = {
  /** Rendering: a progress bar and Cancel. */
  progress(p: number, onCancel: () => void): void;
  /**
   * Finished or failed: a message and a way back. `copy` adds a "Copy headline" button, `share` a
   * "Share..." button that opens the device's share sheet, `still` a "Save a picture instead" button
   * for when the video could not be made.
   */
  done(message: string, ok: boolean, onClose: () => void, more?: ClipMore): void;
  hide(): void;
  readonly visible: boolean;
};

/** Copies text to the clipboard; true when it worked. Falls back to a hidden textarea where the async API is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* fall through to the old way */
  }
  try {
    const ta = el('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** The card over the footage while a share clip renders, and the result line after. All text via textContent. */
export function createClipPanel(): ClipPanel {
  const root = el('div');
  root.id = 'clipUi';
  root.setAttribute('role', 'status');
  root.hidden = true;
  document.body.append(root);
  let escHandler: ((e: KeyboardEvent) => void) | null = null;
  const clearEsc = () => {
    if (escHandler) window.removeEventListener('keydown', escHandler, true);
    escHandler = null;
  };
  const onKey = (fn: () => void) => {
    clearEsc();
    escHandler = (e) => {
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        fn();
      }
    };
    window.addEventListener('keydown', escHandler, true);
  };
  let bar: HTMLElement | null = null;
  let label: HTMLElement | null = null;
  return {
    get visible() {
      return !root.hidden;
    },
    progress(p, onCancel) {
      if (!bar || !label || !root.contains(bar)) {
        const card = el('div', 'clipCard');
        card.append(el('div', 'eyebrow', 'Share clip'), el('h2', '', 'Rendering your clip'));
        const track = el('div', 'clipTrack');
        bar = el('div', 'clipBar');
        track.append(bar);
        label = el('div', 'clipLabel');
        const cancel = el('button', 'btn2', 'Cancel');
        cancel.type = 'button';
        cancel.id = 'clipCancel';
        cancel.addEventListener('click', onCancel);
        card.append(track, label, cancel);
        root.replaceChildren(card);
        onKey(onCancel);
        cancel.focus({ preventScroll: true });
      }
      const pct = Math.round(Math.min(1, Math.max(0, p)) * 100);
      bar.style.width = `${pct}%`;
      label.textContent = `${pct}% · Esc to cancel`;
      root.hidden = false;
    },
    done(message, ok, onClose, more = {}) {
      const { copy, share, still } = more;
      bar = label = null;
      const card = el('div', 'clipCard');
      card.id = 'clipDone';
      card.dataset.ok = String(ok);
      card.append(
        el('div', 'eyebrow', 'Share clip'),
        el('h2', '', more.title ?? (ok ? 'Clip saved' : 'No clip')),
      );
      card.append(el('p', 'clipMsg', message));
      const row = el('div', 'actions');
      const back = el('button', 'btn', 'Back');
      back.type = 'button';
      back.id = 'clipBack';
      back.addEventListener('click', onClose);
      row.append(back);
      if (share) {
        const sh = el('button', 'btn', 'Share...');
        sh.type = 'button';
        sh.id = 'clipShare';
        sh.addEventListener('click', share);
        row.prepend(sh);
      }
      if (still) {
        const st = el('button', 'btn', 'Save a picture instead');
        st.type = 'button';
        st.id = 'clipStill';
        st.addEventListener('click', still);
        row.prepend(st);
      }
      if (copy) {
        const c = el('button', 'btn2', 'Copy headline');
        c.type = 'button';
        c.id = 'clipCopy';
        c.addEventListener('click', copy);
        row.append(c);
      }
      card.append(row);
      root.replaceChildren(card);
      root.hidden = false;
      onKey(onClose);
      back.focus({ preventScroll: true });
    },
    hide() {
      clearEsc();
      bar = label = null;
      root.hidden = true;
      root.replaceChildren();
    },
  };
}
