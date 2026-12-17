// Seed data from eng::seedDefaultCfg and eng::seedStarterProfiles. Checked against the native store.
export const factoryConfig = {
  "v": 2,
  "pad_ring_mode": "ring",
  "pad_ring_r": 161,
  "deck_ring_r": 155,
  "ring_lock_deg": 8,
  "ring_sens": 1,
  "ring_accel": 1.5,
  "ring_inertia": 520,
  "ring_fling": 4,
  "ring_dir": 1,
  "cursor_speed": 1,
  "cursor_accel": 1,
  "cursor_deadzone": 6,
  "scroll_sens": 1,
  "scroll_inertia": 520,
  "scroll_dir": 1,
  "knob_inertia": 380,
  "knob_dir": 1,
  "hold_ms": 400,
  "radial": "",
  "quick_pages": "",
  "tap_drag": true,
  "rim_mode": "scroll_v",
  "rim_step_deg": 15,
  "bright": 80,
  "idle_s": 60,
  "reduce_motion": false,
  "pad_touch_knob": "scroll_v",
  "haptics": true,
  "host_os": "mac",
  "switcher_idle_ms": 900,
  "speaker": true,
  "imu_flip": false,
  "imu_flick": false,
  "clock_analog": false,
  "pomo_min": 25,
  "modes": 63,
  "default_profile": "hid",
  "hid_profile": "hid",
  "defaults": {
    "knob": {
      "m": "scroll_v"
    },
    "rim": {
      "m": "scroll_v"
    },
    "center": {
      "m": "shuttle"
    },
    "pwr1": {
      "t": "dial",
      "op": "quick_settings"
    },
    "pwr2": {
      "t": "switch"
    },
    "boot1": {
      "t": "key",
      "k": "`"
    },
    "boot2": {
      "t": "dial",
      "op": "mode",
      "s": "trackpad"
    },
    "bootH": {
      "t": "dial",
      "op": "layer_mom"
    },
    "tap2": {
      "t": "cc",
      "c": "play_pause"
    },
    "swL": {
      "t": "dial",
      "op": "mode"
    },
    "swR": {
      "t": "dial",
      "op": "mode",
      "d": -1
    },
    "swU": {
      "t": "dial",
      "op": "layer_toggle"
    },
    "swD": {
      "t": "dial",
      "op": "home"
    },
    "flip": {
      "t": "cc",
      "c": "mute"
    }
  },
  "rads": {
    "ptt_ms": 320,
    "ring": "field",
    "pacs_ring": "scroll",
    "dictate": "F4",
    "field_prev": "shift+Tab",
    "field_next": "Tab",
    "undo": "ctrl+z",
    "redo": "ctrl+y",
    "del": "Backspace",
    "word_prev": "ctrl+Left",
    "word_next": "ctrl+Right",
    "ring_ccw": "shift+Tab",
    "ring_cw": "Tab",
    "pacs_ccw": "PageUp",
    "pacs_cw": "PageDown",
    "pacs": [
      {
        "l": "W/L",
        "k": "w"
      },
      {
        "l": "Zoom",
        "k": "z"
      },
      {
        "l": "Prev Ser",
        "k": "PageUp"
      },
      {
        "l": "Next Ser",
        "k": "PageDown"
      },
      {
        "l": "Ruler",
        "k": "m"
      },
      {
        "l": "Reset",
        "k": "r"
      },
      {
        "l": "Invert",
        "k": "i"
      }
    ]
  }
};
export const starterProfiles = [
  {"id":"mac","name":"Mac","accent":"#00b8d9","rev":1,"tiles":6,"layers":1,"slots":[[{"l":"Launch","i":"rocket","tap":{"t":"key","k":"gui+Space"}},{"l":"Clip","i":"clipboard","tap":{"t":"key","k":"ctrl+Space"}},{"l":"Scratch","i":"note","tap":{"t":"key","k":"alt+a"}},{"l":"Shot","i":"camera","tap":{"t":"key","k":"alt+s"}},{"l":"OCR","i":"text","tap":{"t":"key","k":"ctrl+alt+t"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}},{},{},{"l":"CmdMode","i":"command","tap":{"t":"key","k":"ctrl+,"}}]]},
  {"id":"browser","name":"Browser","accent":"#ff8a3d","rev":1,"tiles":6,"layers":1,"slots":[[{"l":"PrevTab","i":"tab_prev","tap":{"t":"key","k":"ctrl+shift+Tab"}},{"l":"NextTab","i":"tab_next","tap":{"t":"key","k":"ctrl+Tab"}},{"l":"NewTab","i":"tab_new","tap":{"t":"key","k":"primary+t"}},{"l":"Close","i":"close","tap":{"t":"key","k":"primary+w"}},{"l":"Back","i":"back","tap":{"t":"key","k":"primary+[","w":"alt+Left"}},{"l":"Reload","i":"reload","tap":{"t":"key","k":"primary+r"}},{},{},{"l":"Find","i":"search","tap":{"t":"key","k":"primary+f"}}]],"match":{"app":["safari","google chrome","brave browser","arc","firefox","zen"]}},
  {"id":"readingroom","name":"Reading Room","accent":"#7c5cff","rev":1,"tiles":8,"layers":2,"slots":[[{"l":"Next","i":"next","tap":{"t":"key","k":"Right"}},{"l":"Prev","i":"prev","tap":{"t":"key","k":"Left"}},{"l":"Reveal","i":"eye","tap":{"t":"key","k":"Space"}},{"l":"Zoom+","i":"zoom_in","tap":{"t":"key","k":"primary+="}},{"l":"Zoom-","i":"zoom_out","tap":{"t":"key","k":"primary+-"}},{"l":"Find","i":"search","tap":{"t":"key","k":"primary+f"}},{"l":"Back","i":"back","tap":{"t":"key","k":"primary+[","w":"alt+Left"}},{"l":"Reload","i":"reload","tap":{"t":"key","k":"primary+r"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}}],[{"l":"PrevTab","i":"tab_prev","tap":{"t":"key","k":"ctrl+shift+Tab"}},{"l":"NextTab","i":"tab_next","tap":{"t":"key","k":"ctrl+Tab"}},{"l":"NewTab","i":"tab_new","tap":{"t":"key","k":"primary+t"}},{"l":"Close","i":"close","tap":{"t":"key","k":"primary+w"}},{"l":"Copy","i":"copy","tap":{"t":"key","k":"primary+c"}},{"l":"Paste","i":"paste","tap":{"t":"key","k":"primary+v"}},{"l":"Undo","i":"undo","tap":{"t":"key","k":"primary+z"}},{"l":"Full","i":"fullscreen","tap":{"t":"key","k":"ctrl+gui+f","w":"F11"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}}]],"match":{"title":["Reading Room"]}},
  {"id":"anki","name":"Anki","accent":"#4caf50","rev":1,"tiles":6,"layers":2,"slots":[[{"l":"Again","i":"again","tap":{"t":"key","k":"1"}},{"l":"Hard","i":"hard","tap":{"t":"key","k":"2"}},{"l":"Good","i":"good","tap":{"t":"key","k":"3"}},{"l":"Easy","i":"easy","tap":{"t":"key","k":"4"}},{"l":"Undo","i":"undo","tap":{"t":"key","k":"primary+z"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}},{},{},{"l":"Flip","i":"flip","tap":{"t":"key","k":"Space"},"hold":{"t":"key","k":"e"}}],[{"l":"Edit","i":"edit","tap":{"t":"key","k":"e"}},{"l":"Bury","i":"bury","tap":{"t":"key","k":"-"}},{"l":"Suspend","i":"pause","tap":{"t":"key","k":"shift+2"}},{"l":"Flag","i":"flag","tap":{"t":"key","k":"primary+1"}},{"l":"Replay","i":"replay","tap":{"t":"key","k":"r"}},{"l":"Mark","i":"star","tap":{"t":"key","k":"shift+8"}},{},{},{"l":"Flip","i":"flip","tap":{"t":"key","k":"Space"}}]],"match":{"app":["anki"],"bundle":["net.ankiweb"]}},
  {"id":"obsidian","name":"Obsidian","accent":"#8e5cf7","rev":1,"tiles":6,"layers":1,"slots":[[{"l":"Open","i":"open","tap":{"t":"key","k":"primary+o"}},{"l":"Cmd","i":"command","tap":{"t":"key","k":"primary+p"}},{"l":"Daily","i":"calendar","tap":{"t":"mac","s":"obsidian_daily"}},{"l":"Find","i":"search","tap":{"t":"key","k":"primary+shift+f"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}},{"l":"Back","i":"back","tap":{"t":"key","k":"primary+alt+Left"}},{},{},{"l":"Scratch","i":"note","tap":{"t":"key","k":"alt+a"}}]],"match":{"app":["obsidian"],"bundle":["md.obsidian"]}},
  {"id":"code","name":"Code","accent":"#3d8bff","rev":1,"tiles":6,"layers":1,"slots":[[{"l":"Palette","i":"command","tap":{"t":"key","k":"primary+shift+p"}},{"l":"Voice","i":"mic","tap":{"t":"key","k":"`"}},{"l":"CmdMode","i":"command","tap":{"t":"key","k":"ctrl+,"}},{"l":"Clip","i":"clipboard","tap":{"t":"key","k":"ctrl+Space"}},{"l":"OCR","i":"text","tap":{"t":"key","k":"ctrl+alt+t"}},{"l":"PrevTab","i":"tab_prev","tap":{"t":"key","k":"primary+shift+["}},{},{},{"l":"Scratch","i":"note","tap":{"t":"key","k":"alt+a"}}]],"match":{"app":["code","cursor","terminal","iterm2","ghostty","t3"],"bundle":["vscode","com.apple.dt.xcode","com.todesktop.230313mzl4w4u92","antigravity","com.googlecode.iterm2"]}},
  {"id":"hid","name":"HID","accent":"#9e9e9e","rev":1,"tiles":6,"layers":1,"slots":[[{"l":"Copy","i":"copy","tap":{"t":"key","k":"primary+c"}},{"l":"Paste","i":"paste","tap":{"t":"key","k":"primary+v"}},{"l":"Undo","i":"undo","tap":{"t":"key","k":"primary+z"}},{"l":"Redo","i":"redo","tap":{"t":"key","k":"primary+shift+z","w":"ctrl+y"}},{"l":"PrevTab","i":"tab_prev","tap":{"t":"key","k":"ctrl+shift+Tab"}},{"l":"NextTab","i":"tab_next","tap":{"t":"key","k":"ctrl+Tab"}},{},{},{"l":"Play","i":"play","tap":{"t":"cc","c":"play_pause"}}]]},
];
