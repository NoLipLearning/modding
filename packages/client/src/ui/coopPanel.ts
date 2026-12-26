import type { Coop } from '../net/coop';
import { joinLink, useServer } from '../net/coop';
import { lanCode, lanPage, lanWs, readJoinCode, type LanHost } from '../net/lan';
import { desktop } from '../desktop';
import type { Settings } from '../settings';
import { bindCoopOnline } from './coopOnline';
import { bindMicTest, teammateRows, updatePings, type VoiceControls } from './voiceUi';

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
    /** Host only: free roam for the whole room. */
    startRoam(): void;
    /** Host only, once this computer has found the secret horde: Mandatory Overtime for the whole room. */
    startHorde(): void;
    hordeFound(): boolean;
    /** Back into the call the others are on. */
    stepIn(): void;
    leave(): void;
    save(): void;
  } & VoiceControls,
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
  /** "Opening a room…" is up: it goes once you are in one. */
  let waiting = false;
  const status = (t: string) => {
    waiting = false;
    statusEl.textContent = t;
  };
  const wait = (t: string) => {
    status(t);
    waiting = true;
  };
  /** On this network (plan D5): the computer whose app runs the room, and whether it is this one. */
  let lan: LanHost | null = null;
  let hostingLan = false;
  const app = desktop();
  const useOnline = () => {
    lan = null;
    useServer(null);
  };
  const endLan = () => {
    if (hostingLan) app?.stopLan?.();
    hostingLan = false;
    useOnline();
  };
  $('hostBtn').addEventListener('click', () => {
    endLan();
    wait('Opening a room…');
    on.host(name());
  });
  const lanBtn = $<HTMLButtonElement>('lanHostBtn');
  if (app?.hostLan) {
    lanBtn.hidden = false;
    $('lanHostNote').hidden = false;
    codeIn.placeholder = 'CODE or network code';
  }
  lanBtn.addEventListener('click', () => {
    if (!app?.hostLan) return;
    status('Starting the game server on this computer…');
    void app.hostLan().then((r) => {
      if (!r.ok) return status(`Could not host on this network: ${r.why}`);
      lan = { ip: r.ip, port: r.port };
      hostingLan = true;
      // This computer talks to its own server directly; friends use the address in the code.
      useServer(lanWs({ ip: '127.0.0.1', port: r.port }));
      wait('Opening a room…');
      on.host(name());
    });
  });
  const join = () => {
    const read = readJoinCode(codeIn.value);
    if (!read) return status('Type the 4-letter room code, or the longer network code from the host.');
    // A secure web page may not talk to a computer on your network; the app and the host's own page can.
    if (read.host && location.protocol === 'https:')
      return status('Network codes work in the desktop app. In a browser, open the link the host copies.');
    endLan();
    if (read.host) {
      lan = read.host;
      useServer(lanWs(read.host));
    }
    wait(`Joining ${read.room}…`);
    on.join(read.room, name());
  };
  $('joinBtn').addEventListener('click', join);
  codeIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });
  $('copyLink').addEventListener('click', () => {
    const link = lan ? lanPage(lan, coop.code) : joinLink(coop.code);
    void navigator.clipboard?.writeText(link).then(
      () =>
        status(
          lan
            ? 'Link copied. Friends on your network can open it in a browser, no app needed.'
            : 'Invite link copied. Send it to your partner.',
        ),
      () => status(link),
    );
  });
  $('coopStart').addEventListener('click', () => on.start());
  $('coopShift').addEventListener('click', () => on.startShift());
  $('coopRoam').addEventListener('click', () => on.startRoam());
  $('coopHorde').addEventListener('click', () => on.startHorde());
  $('coopBack').addEventListener('click', () => {
    wait('Getting you back in…');
    on.stepIn();
  });
  $('leaveBtn').addEventListener('click', () => {
    on.leave();
    endLan();
  });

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

  const micTest = bindMicTest($<HTMLButtonElement>('micTestBtn'), $('micBar'), $('micNote'));

  const room = new URLSearchParams(location.search).get('room');
  if (room) codeIn.value = room.toUpperCase().slice(0, 4);

  function refresh(): void {
    const inRoom = coop.status === 'lobby' || coop.status === 'playing' || coop.status === 'ended';
    $('coopForm').hidden = inRoom;
    $('lobby').hidden = !inRoom;
    $('coopNavNote').textContent = inRoom ? `In room ${coop.code}` : 'Play with up to 5 officers';
    if (!inRoom) return micTest.stop();
    if (waiting && !coop.canStepIn) status('');
    $('coopBack').hidden = !coop.canStepIn;
    $('lobbyCode').textContent = (lan && lanCode(lan, coop.code)) || coop.code;
    $('lobbyPlayers').replaceChildren(...teammateRows(coop.players, coop.id, coop.players[0]?.id, on));
    updatePings($('lobbyPlayers'), (id) => coop.pingOf(id));
    const start = $<HTMLButtonElement>('coopStart');
    start.hidden = !coop.isHost || coop.status === 'playing';
    start.textContent = coop.status === 'lobby' ? 'Start the call together' : 'Run the call again';
    $('coopShift').hidden = start.hidden;
    $('coopRoam').hidden = start.hidden;
    // The horde stays a secret: the button shows only for a host who has already found it.
    $('coopHorde').hidden = start.hidden || !on.hordeFound();
    $('coopCallField').hidden = start.hidden;
    $('actPick').hidden = start.hidden;
    const alone = coop.players.length < 2;
    $<HTMLButtonElement>('coopAct').disabled = alone;
    $('actNeeds').hidden = !alone;
    $('lobbyNote').textContent = coop.isHost
      ? hostingLan
        ? 'This computer is running the game for your network. Friends on the same Wi-Fi type the code above into Join in their app, or open the copied link in a browser.'
        : `Up to 5 officers. Send your friends the invite link or the room code.`
      : coop.status === 'playing' || coop.canStepIn
        ? 'A call is under way.'
        : 'Waiting for the host to start the call.';
  }
  refresh();
  // Everyone's connection in the lobby, kept fresh while it shows (the server passes pings on every 2 s).
  setInterval(() => {
    if (!$('lobby').hidden) updatePings($('lobbyPlayers'), (id) => coop.pingOf(id));
  }, 2000);
  return { refresh, status };
}
