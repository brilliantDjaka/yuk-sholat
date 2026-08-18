// Libsoup 3 HTTP backend for `SholatClient` — runtime only.
//
// This module imports `gi://Soup` / `gi://GLib` / `gi://Gio` and therefore
// can only be loaded inside gnome-shell / the preferences process. It is
// never imported by Node tests. `extension.ts` and `prefs.ts` construct
// `new SholatClient(new SoupHttpBackend())` explicitly.

import Soup from 'gi://Soup';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import type { HttpBackend, HttpResponse } from './sholat.js';

const decoder = new TextDecoder();

export class SoupHttpBackend implements HttpBackend {
  private _session = new Soup.Session();

  constructor() {
    this._session.timeout = 10;
    this._session.idle_timeout = 30;
  }

  async get(url: string): Promise<HttpResponse> {
    const msg = Soup.Message.new('GET', url);

    const bytes = await new Promise<GLib.Bytes>((resolve, reject) => {
      this._session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (_s: unknown, res: Gio.AsyncResult) => {
        try {
          resolve(this._session.send_and_read_finish(res));
        } catch (err) {
          reject(err);
        }
      });
    });

    const data = bytes.get_data();
    const body = data ? decoder.decode(data) : '';
    return { status: msg.status_code, body };
  }
}
