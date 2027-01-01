/**
 * The rest of a web page that the browser game leans on besides its elements (dom.ts): addresses, files, the clipboard.
 * Import it before web.ts, which has emptier ones for whoever does without a page.
 */
import { FilmBlob } from '../record';

type Any = Record<string, unknown>;
const g = globalThis as unknown as Any;
type Host = {
  Copy(text: string): void;
  Paste(): string;
  /** Puts a file made here with what the player downloads. */
  Keep?(name: string, path: string): boolean;
  /** Keeps this with what the player downloads. False: it could not. */
  Save?(name: string, text: string): boolean;
  /** Asks the player for a file. What is in it comes later, through `picked`. */
  Pick?(): void;
  /** A picture from the game's own folder, for the sheet with this number. How wide and high it is; '': there is none. */
  Still?(id: number, file: string): string;
  /** The dots of a canvas in the page, which are all there is on it. */
  Dots?(id: number, rgba: Uint8Array): void;
  /** Somebody here plays films. */
  readonly Rolls?: boolean;
  /** Every film there is now, as JSON: its number, its file, whether it plays and starts over. */
  Films?(all: string): void;
};
export const host = () => (g.hosts as { menu?: Host } | undefined)?.menu;

const plus = (s: string) => decodeURIComponent(s.replace(/\+/g, ' '));
g.URLSearchParams = class {
  private readonly all: [string, string][];
  constructor(text = '') {
    this.all = text
      .replace(/^\?/, '')
      .split('&')
      .filter(Boolean)
      .map((p) => {
        const [k, ...v] = p.split('=');
        return [plus(k!), plus(v.join('='))];
      });
  }
  get = (name: string) => this.all.find(([k]) => k === name)?.[1] ?? null;
  has = (name: string) => this.all.some(([k]) => k === name);
};
/** Of a web address, the parts that the co-op files read and change. */
g.URL = class {
  protocol = '';
  host = '';
  pathname = '/';
  search = '';
  static createObjectURL = (what: Blob) => {
    // Of a film the address says where it lies, for whoever plays it.
    const url = `blob:${(what as unknown) instanceof FilmBlob ? (what as unknown as FilmBlob).path : ++blobs}`;
    given.set(url, what);
    return url;
  };
  static revokeObjectURL = (url: string) => void given.delete(url);
  readonly searchParams = {
    set: (k: string, v: string) =>
      void (this.search += `${this.search ? '&' : '?'}${k}=${encodeURIComponent(v)}`),
  };
  constructor(text: string) {
    const m = /^([a-z]+:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?/i.exec(text);
    if (m) [this.protocol, this.host, this.pathname, this.search] = [m[1]!, m[2]!, m[3] || '/', m[4] ?? ''];
    else this.pathname = text;
  }
  get href() {
    return this.toString();
  }
  toString() {
    return this.protocol ? `${this.protocol}//${this.host}${this.pathname}${this.search}` : this.pathname;
  }
};

/** A file made here or picked by the player: only text. */
export class Text {
  readonly size: number;
  constructor(
    private readonly parts: unknown[],
    readonly how: { type?: string } = {},
  ) {
    this.size = parts.join('').length;
  }
  get type(): string {
    return this.how.type ?? '';
  }
  text = async (): Promise<string> => this.parts.join('');
}
/** A page puts what it recorded in a blob of its own; one film stays that film. */
g.Blob ??= class extends Text {
  constructor(parts: unknown[], how?: { type?: string }) {
    super(parts, how);
    if (parts[0] instanceof FilmBlob) return parts[0] as unknown as this;
  }
};
const given = new Map<string, Blob>();
let blobs = 0;
/** A link with a `download` was pressed. */
export async function download(url: string, name: string): Promise<void> {
  const what = given.get(url);
  if ((what as unknown) instanceof FilmBlob) host()?.Keep?.(name, (what as unknown as FilmBlob).path);
  else if (what) host()?.Save?.(name, await what.text());
}

// An invite is a link to the online game: whoever gets it can play in a browser at once.
g.location = {
  protocol: 'app:',
  hostname: '',
  host: '',
  origin: '',
  pathname: '/',
  search: '',
  href: 'https://critical-incident.onrender.com/',
  ...(g.at as Any | undefined),
};
g.navigator = {
  userAgent: 'Unity',
  platform: '',
  language: 'en',
  clipboard: {
    writeText: async (s: string) => {
      if (!host()) throw new Error('nowhere to copy to');
      host()!.Copy(s);
    },
  },
};
g.cancelAnimationFrame ??= () => {};
/** The style sheet asks these itself (css.ts). Asked by the game: a calm picture, a mouse. All no. */
g.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
g.TextEncoder ??= class {
  /** UTF-8, by way of the one thing every engine has that knows it. */
  encode(text = ''): Uint8Array {
    const s = encodeURIComponent(text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd')); // prettier-ignore
    return Uint8Array.from(s.match(/%..|[^]/g) ?? [], (c) =>
      c[1] ? parseInt(c.slice(1), 16) : c.charCodeAt(0),
    );
  }
};
