import { tr } from "../../../i18n";
// Web-only subset of wotori/piano lib/bleMidi.ts, same channel message decoder.
const MIDI_SERVICE = "03b80e5a-ede8-4b33-a751-6ce34ec4c700";
const MIDI_CHARACTERISTIC = "7772e5db-3868-4112-a1a9-f2669d106bf3";

type Sink = (bytes: Uint8Array, port: string) => void;
type Device = EventTarget & {
  name?: string;
  gatt: {
    connected: boolean;
    disconnect(): void;
    connect(): Promise<{
      getPrimaryService(id: string): Promise<{ getCharacteristic(id: string): Promise<Characteristic> }>;
    }>;
  };
};
type Characteristic = EventTarget & {
  value?: DataView;
  startNotifications(): Promise<unknown>;
  stopNotifications(): Promise<unknown>;
};
type Browser = Navigator & {
  bluetooth?: { requestDevice(filter: { filters: { services: string[] }[] }): Promise<Device> };
};

/**
 * Decode one BLE-MIDI packet and forward complete channel messages.
 *
 * Packet layout (BLE-MIDI spec): [header] then repeating
 * [timestampLow][status][data...] where running status lets subsequent
 * messages omit the status byte (and share the previous one). Header and
 * timestamp bytes always have bit 7 set; MIDI data bytes never do.
 */
export function decodePacket(data: Uint8Array, injectMidiMessage: Sink) {
  let i = 1; // skip header byte
  let status = 0;
  let inSysex = false;

  while (i < data.length) {
    const byte = data[i];

    if (byte & 0x80) {
      // Timestamp byte - the next byte with bit 7 set (if any) is a status.
      i += 1;
      if (i < data.length && data[i] & 0x80) {
        const candidate = data[i];
        i += 1;
        if (candidate === 0xf0) {
          inSysex = true;
          continue;
        }
        if (candidate === 0xf7) {
          inSysex = false;
          continue;
        }
        if (candidate >= 0xf8) continue; // realtime - ignore
        status = candidate;
      }
      continue;
    }

    if (inSysex || !status) {
      i += 1;
      continue;
    }

    const command = status & 0xf0;
    // Include control changes for pedals and mapped lesson controls.
    if (command === 0x80 || command === 0x90 || command === 0xa0 || command === 0xb0 || command === 0xe0) {
      if (i + 1 < data.length && !(data[i + 1] & 0x80)) {
        injectMidiMessage(Uint8Array.from([status, data[i], data[i + 1]]), "ble");
        i += 2;
      } else {
        i += 1; // truncated message - drop
      }
    } else {
      // program change / channel pressure: single data byte, not used here
      i += 1;
    }
  }
}

export type Transport = "Bluetooth" | "MIDI";

export class MidiInput {
  private epoch = 0;
  private device?: Device;
  private detach = () => {};
  constructor(
    private send: Sink,
    private reset: () => void,
    private status: (title: string, transport?: Transport) => void,
  ) {}
  close = () => {
    ++this.epoch;
    this.detach();
    this.detach = () => {};
    this.reset();
    this.status("");
  };
  connect = async (kind: Transport) => {
    this.close();
    const current = this.epoch,
      alive = () => this.epoch === current;
    this.status(tr("Выберите инструмент…"), kind);
    try {
      if (!window.isSecureContext) throw new Error(tr("Для MIDI откройте приложение через HTTPS или localhost."));
      if (kind === "MIDI") {
        if (!navigator.requestMIDIAccess)
          throw new Error(tr("В этом браузере нет Web MIDI. Попробуйте Bluetooth или клавиши компьютера."));
        const access = await navigator.requestMIDIAccess();
        if (!alive()) return;
        const inputs = new Set<MIDIInput>();
        const unbind = () => {
          for (const input of inputs) {
            input.onmidimessage = null;
            void input.close().catch(() => {});
          }
          inputs.clear();
        };
        const bind = () => {
          if (!alive()) return;
          for (const input of inputs)
            if (input.state !== "connected") {
              input.onmidimessage = null;
              inputs.delete(input);
              this.reset();
            }
          access.inputs.forEach((input) => {
            if (input.state !== "connected" || inputs.has(input)) return;
            inputs.add(input);
            input.onmidimessage = (event) => {
              if (alive() && event.data) this.send(event.data, input.id);
            };
          });
          this.status([...inputs].map((i) => i.name || "MIDI").join(", ") || tr("Ожидаю MIDI-устройство"), kind);
        };
        access.onstatechange = bind;
        this.detach = () => {
          access.onstatechange = null;
          unbind();
        };
        bind();
        return;
      }
      const bluetooth = (navigator as Browser).bluetooth;
      if (!bluetooth) throw new Error(tr("Web Bluetooth недоступен. Подключите пианино в системе и выберите MIDI."));
      const device = await bluetooth.requestDevice({ filters: [{ services: [MIDI_SERVICE] }] });
      if (!alive()) return;
      this.device = device;
      let ch: Characteristic | undefined;
      const lost = () => {
        if (alive() && !device.gatt.connected) {
          this.close();
          this.status(tr("Связь с пианино прервана. Подключите его снова."));
        }
      };
      const receive = () => {
        const view = ch?.value;
        if (alive() && view)
          decodePacket(new Uint8Array(view.buffer, view.byteOffset, view.byteLength), this.send);
      };
      device.addEventListener("gattserverdisconnected", lost);
      this.detach = () => {
        this.device = undefined;
        device.removeEventListener("gattserverdisconnected", lost);
        ch?.removeEventListener("characteristicvaluechanged", receive);
        if (device.gatt.connected) {
          void ch?.stopNotifications().catch(() => {});
          device.gatt.disconnect();
        }
      };
      const server = await device.gatt.connect();
      if (!alive()) {
        if (this.device !== device && device.gatt.connected) device.gatt.disconnect();
        return;
      }
      const service = await server.getPrimaryService(MIDI_SERVICE);
      if (!alive()) return;
      ch = await service.getCharacteristic(MIDI_CHARACTERISTIC);
      if (!alive()) return;
      ch.addEventListener("characteristicvaluechanged", receive);
      await ch.startNotifications();
      if (alive()) this.status(device.name || "BLE MIDI", kind);
    } catch (e) {
      if (!alive()) return;
      this.close();
      if (e instanceof DOMException && e.name === "NotFoundError") return;
      this.status(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : tr("Не удалось подключиться. Проверьте доступ и режим MIDI на инструменте."),
      );
    }
  };
}
