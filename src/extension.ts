import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

const _ = (s: string): string => s;

export default class YukSholatExtension extends Extension {
  private _label?: St.Label;
  private _timeoutId?: number;

  override enable(): void {
    this._label = new St.Label({ text: _('Yuk Sholat'), style_class: 'yuk-sholat-label' });
    this._refresh();
    this._timeoutId = GLib.timeout_add_seconds(
      GLib.PRIORITY_DEFAULT,
      60,
      () => {
        this._refresh();
        return GLib.SOURCE_CONTINUE;
      },
    );
    log('yuk-sholat: enabled');
  }

  override disable(): void {
    if (this._timeoutId !== undefined) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = undefined;
    }
    this._label?.destroy();
    this._label = undefined;
    log('yuk-sholat: disabled');
  }

  private _refresh(): void {
    log('yuk-sholat: refresh');
  }
}

void Gio;