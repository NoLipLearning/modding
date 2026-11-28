import type { Coop } from '../net/coop';
import { joinLink } from '../net/coop';
import type { Settings } from '../settings';
import { bindCoopOnline } from './coopOnline';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export type CoopPanel = {
  /** Redraws the form, the lobby and the status line from the connection. */
  refresh(): void;
  status(text: string): void;
};

/**
 * The menu's co-op block: your name, host a room or join one by code, then the lobby with the
 * code, an invite link, who is in, and (for the host) the start button.
 */
export function bindCoopPanel(
  coop: Coop,
  settings: Settings,
  on: {
    host(name: string): void;
    join(code: string, name: string): void;
    start(): void;
    /** Host only: a Patrol Shift for the whole room instead of one call. */
    startShift(): void;
    leave(): void;
    save(): void;
    /** Mutes one teammate's voice for you. */
    mute(id: string, on: boolean): void;
    muted(id: string): boolean;
  },
): CoopPanel {
  const nameIn = $<HTMLInputElement>('coopName');
  const codeIn = $<HTMLInputElement>('joinCode');
  const statusEl = $('coopStatus');
  nameIn.value = settings.name;
  nameIn.addEventListener('input', () => {
    settings.name = nameIn.value.slice(0, 16);
    on.save();
  });
  const name = () => settings.name.trim() || 'Officer';
  const status = (t: string) => {
    statusEl.textContent = t;
  };
  $('hostBtn').addEventListener('click', () => {
    status('Opening a room…');
    on.host(name());
  });
  const join = () => {
    const code = codeIn.value.trim().toUpperCase();
    if (code.length !== 4) return status('Type the 4-letter room code.');
    status(`Joining ${code}…`);
    on.join(code, name());
  };
  $('joinBtn').addEventListener('click', join);
  codeIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });
  $('copyLink').addEventListener('click', () => {
    const link = joinLink(coop.code);
    void navigator.clipboard?.writeText(link).then(
      () => status('Invite link copied. Send it to your partner.'),
      () => status(link),
    );
  });
  $('coopStart').addEventListener('click', () => on.start());
  $('coopShift').addEventListener('click', () => on.startShift());
  $('leaveBtn').addEventListener('click', () => on.leave());

  // Whether the co-op server is up, checked each time the Co-op screen opens (a free hosted
  // server may need waking). Single-player pages never ask.
  const screen = $('coopOnline').closest<HTMLElement>('[data-screen]');
  let online: ReturnType<typeof bindCoopOnline> | null = null;
  const onShow = () => {
    if (!screen || screen.hidden) return;
    if (!online) online = bindCoopOnline($('coopOnline'));
    else if (online.state() !== 'ready' && online.state() !== 'waking') online.check();
  };
  if (screen) new MutationObserver(onShow).observe(screen, { attributes: true, attributeFilter: ['hidden'] });
  onShow();

  const room = new URLSearchParams(location.search).get('room');
  if (room) codeIn.value = room.toUpperCase().slice(0, 4);

  function refresh(): void {
    const inRoom = coop.status === 'lobby' || coop.status === 'playing' || coop.status === 'ended';
    $('coopForm').hidden = inRoom;
    $('lobby').hidden = !inRoom;
    $('coopNavNote').textContent = inRoom ? `In room ${coop.code}` : 'Play with up to 5 officers';
    if (!inRoom) return;
    $('lobbyCode').textContent = coop.code;
    $('lobbyPlayers').replaceChildren(
      ...coop.players.map((p, i) => {
        const li = document.createElement('li');
        li.textContent = `${p.name}${i === 0 ? ' (host)' : ''}${p.id === coop.id ? ' (you)' : ''} `;
        if (p.id !== coop.id) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mute';
          const label = () => (b.textContent = on.muted(p.id) ? 'Unmute' : 'Mute');
          label();
          b.addEventListener('click', () => {
            on.mute(p.id, !on.muted(p.id));
            label();
          });
          li.append(b);
        }
        return li;
      }),
    );
    const start = $<HTMLButtonElement>('coopStart');
    start.hidden = !coop.isHost || coop.status === 'playing';
    start.textContent = coop.status === 'lobby' ? 'Start the call together' : 'Run the call again';
    $('coopShift').hidden = start.hidden;
    $('coopCallField').hidden = start.hidden;
    $('lobbyNote').textContent = coop.isHost
      ? `Up to 5 officers. Send your friends the invite link or the room code.`
      : coop.status === 'playing'
        ? 'A call is under way.'
        : 'Waiting for the host to start the call.';
  }
  refresh();
  return { refresh, status };
}
