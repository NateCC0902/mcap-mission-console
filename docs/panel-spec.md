# Panel Spec — Authoritative Mockup UI Contract

The pixel-and-token-exact UI contract for the USV Sensor Console, ported from the mockup
`<mockup>.dc.html` (a `.dc.html` design file). **This doc is the
authoritative source for all visuals**: theme tokens, fonts, every card's layout and data
bindings, the footer transport, and the `DCLogic` → zustand state port. When building any UI,
the implementer MUST port this exactly (exact hex, fonts, radii, keyframes) and invoke the
`frontend-design` skill. Sibling docs: **design.md** (architecture), **implementation-plan.md**
(build phases — the UI tasks P0-T2 / P3 / P4-T5 gate on this doc), **bag-reference.md** (real
topic/field/unit ground truth), **tech-notes.md** (library APIs + the §6 clock model).

> **What is authoritative here vs. elsewhere.** This doc defines the **layout, theme, and
> interaction model** (the visual contract). It does **NOT** define data sources — the mockup's
> deterministic data generators (`DCLogic.gen()`), its synthetic field values, and its fake
> header stats (`1.84 GB · 38 topics · 412,907 messages`, dual Wi-Fi/LTE, CPU/GPU/RAM meters,
> 2D detection boxes) are a **layout reference only**. Real data bindings come from
> **design.md §4** (card → real topic mapping) and **bag-reference.md** (units/semantics).
> Per the project's no-fabrication rule, any mockup readout with no real bag source (CPU/GPU/RAM,
> LTE link, camera detection boxes) renders **"n/a"/empty** — port the *layout*, not the fake number.
> The mockup also uses synthetic playback (`duration=480`, `t` in playback-seconds); the real app
> substitutes the absolute-ns clock from **tech-notes.md §6 / implementation-plan.md P0-T3**
> (see §6 below for how the `DCLogic` loop maps onto it).

Single-screen dark naval telemetry replay UI. Everything below is exact; an implementer can build
the React + zustand port without re-reading the HTML.

---

## 1. Global theme tokens

### Colors (exact hex)
| Role | Hex |
|---|---|
| App background (base) | `#060c16` |
| App background (radial overlay) | `radial-gradient(1200px 600px at 70% -10%, #0c1a2e, #060c16 60%)` |
| Header gradient | `linear-gradient(180deg, #0b1626, #080f1c)` |
| Sidebar bg | `#080f1c` |
| Footer gradient | `linear-gradient(180deg, #0a1322, #080f1c)` |
| Card body gradient | `linear-gradient(180deg, #0c1525, #0a1120)` |
| Card header gradient | `linear-gradient(180deg, #0e1626, #0b1322)` |
| Inset panel / chip bg | `#0a1322` |
| Inset panel bg alt | `#0a1120` |
| Sidebar-row hover bg | `#0e1a2c` |
| Button bg / inactive chip | `#0e1a2c` / `#0c1626` |
| Button hover bg | `#13233a` / `#13223a` |
| Track / progress base | `#13243a` |
| Viz dark backgrounds | `#070e1a`, `#0a1626` |
| **Border (primary)** | `#13243a` |
| Border (card outer) | `#16283f` |
| Border (button/control) | `#1c3047` |
| Scrollbar thumb / hover | `#1c3047` / `#284564` |
| **Text tier 1 (bright)** | `#f0f7fc` / `#eaf3fb` (titles), `#dce8f5` (body default), `#cfe0ee` (values) |
| Text tier 2 (mid) | `#7d93ad`, `#8095ad` |
| **Text tier 3 (muted)** | `#56697f` (labels), `#5b6f86` (subtitles) |
| Text tier 4 (faint) | `#42566b`, `#3a4f63`, `#32465c`, `#3a4a5c` |

### Accent palette (semantic)
| Token | Hex | Used by |
|---|---|---|
| Cyan (primary accent) | `#22d3ee` | logo, mission time, GNSS, active bars, play button, scrubber, X-axis, REC playhead |
| Cyan light | `#67e8f9` (active chip text), `#a5f3fc` (vessel marker stroke), `#9fd8e6`/`#9aa6d6` (overlays) |
| Teal | `#2dd4bf` (pitch, sonar accent) / light `#c4b5fd` is violet not teal |
| Green | `#34d399` (nominal status dot, Y-axis, RTK fix, stbd thruster), light `#6ee7b7`/`#a5f3fc` |
| Amber | `#fbbf24` (warning status, radar, Z-axis, tall lidar, IMU horizon aircraft) |
| Red | `#f87171` (REC, alerts, near lidar/radar returns), text `#f3b0b0` |
| Violet | `#a78bfa` (LiDAR card accent, side thrusters, RAM bar), light `#c4b5fd` |
| Blue | `#60a5fa` (propulsion card icon) |
| Orange | `#fb923c` (power/inverter card icon, load %) |
| Pink | `#f472b6` (camera PERSON detection, /oakd topic color) |
| Slate | `#94a3b8` (log card icon, /diagnostics color) |
| Lidar-3D height ramp | water `#1f8fb0` → `#22d3ee` → `#2dd4bf` → `#34d399` → tall `#fbbf24` |
| Seabed fill / line | `rgba(122,86,56,0.4)` fill, `#e8b07a` line |
| IMU horizon sky/ground | sky `#2a6da8`, ground `#7a5638`, horizon line `#eaf3fb` |

### Fonts (3 families, Google Fonts)
Import: `Space Grotesk` (400;500;600;700), `IBM Plex Sans` (400;500;600), `IBM Plex Mono` (400;500;600).
- **IBM Plex Sans** — body default (`body{font-family:'IBM Plex Sans',system-ui,sans-serif}`), small labels.
- **Space Grotesk** — display: app title, every card title, big numeric readouts (sonar depth `30px`, comms `16px`).
- **IBM Plex Mono** — all numeric/telemetry values, topic chips, device-id subtitles, log rows, timestamps, RSSI, chip labels.

### Spacing / radius / type conventions
- `*{box-sizing:border-box}`, `html,body{margin:0;padding:0}`, `-webkit-font-smoothing:antialiased`.
- Border-radius: cards `14px`; inset panels `8–10px` (commonly `8`/`9`); chips/buttons `6–8px`; pills `7px`; progress bars `3–4px`; status dots `50%`; icon tiles `8px`.
- Card header padding `11px 14px`; card body padding `13px`; sidebar rows `9px 12px`; chips `5px 11px`.
- Status dots `8px` (sidebar) / `6–7px` (inline) with `box-shadow:0 0 6–7px <color>` glow.
- Scrollbar: `9px`, thumb `#1c3047` r6, track transparent.

### @keyframes
```css
@keyframes sweep   { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }   /* radar/lidar sweep line — note: actual sweep is driven by JS state (lidar.sweep), this is decorative */
@keyframes recpulse{ 0%,100%{opacity:1} 50%{opacity:.3} }                          /* REC dots, 1.5–1.6s infinite */
@keyframes scan    { 0%{transform:translateY(-100%)} 100%{transform:translateY(2000%)} } /* camera scanline, 4.5s linear infinite */
```

### Root layout
`div{height:100vh;display:flex;flex-direction:column;overflow:hidden}` → header (60px) / `div{flex:1;display:flex;min-height:0}` (sidebar 272px + main flex:1) / footer.

---

## 2. Header  (`height:60px`, `padding:0 18px`, `border-bottom:1px solid #13243a`)

Flex row, `gap:16px`, `align-items:center`. Elements left→right:

1. **Logo + title group** (`gap:11px`):
   - SVG `38×38` viewBox `0 0 38 38`: outer hex `M19 2 L34 10.5 L34 27.5 L19 36 L4 27.5 L4 10.5 Z` (stroke `#22d3ee` 1.4, opacity .55); inner hex fill `rgba(34,211,238,0.07)` stroke `#2dd4bf`; wave arc `M11 24 Q19 14 27 24` stroke `#22d3ee` 1.6; center `circle r2 #22d3ee`.
   - Title: Space Grotesk 700 15px `#f0f7fc` — "NCKU **USV** Sensor Console" (USV in `#22d3ee`). Subtitle 10.5px `#5b6f86`: "Autonomous Surface Vessel · National Cheng Kung University".

2. **File-info chip** (`padding:6px 12px`, bg `#0a1322`, border `#16283f`, r9): file-icon SVG (14px, stroke `#5b6f86`) + two lines:
   - Line 1 Mono 11.5px `#cfe0ee`: the real file name (mockup shows `anping_bay_survey_2026-06-12.mcap`).
   - Line 2 9.5px `#5b6f86`: real summary — `6.2 GB · 57 topics · 322,405 messages · MCAP`. (Mockup's `1.84 GB · 38 topics · 412,907 messages · MCAP v0.4` is fake; bind to the real `bagStore.summary` per implementation-plan.md P1-T5.)

3. `<div style="flex:1">` spacer.

4. **Comms summary chip** (`padding:5px 11px`, bg `#0a1322`, border `#16283f`, r8): wifi-icon SVG (15px stroke `#22d3ee`) + 4-bar signal SVG `26×17` (rects x=0/7/14/21, heights 5/9/13/17, fills `{{comms.ac1..ac4}}`) + text block: Mono 11px `#cfe0ee` `{{comms.active}}` / Mono 9px `#5b6f86` `{{comms.aRssi}} dBm`. (Real: derive from `/wifi/*`; there is no LTE in the bag.)

5. **Mission time + REC** (`gap:14px`, Mono):
   - Right-aligned: 9px `#56697f` letter-spacing 1px "MISSION TIME" / 14px `#22d3ee` `T+ {{play.cur}}`.
   - REC badge (`padding:6px 11px`, bg `rgba(248,113,113,0.08)`, border `rgba(248,113,113,0.25)`, r8): `8px` dot `#f87171` `animation:recpulse 1.6s infinite` + 11px `#f3b0b0` letter-spacing 1.5px "REC · PLAYBACK".

Header consumes: `comms.ac1..ac4`, `comms.active`, `comms.aRssi`, `play.cur`.

---

## 3. Sidebar  (`<aside>` width `272px`, border-right `#13243a`, bg `#080f1c`, flex column)

### 3a. Filter chips block (`padding:14px 16px 10px`)
- Header 10px letter-spacing 1.5px `#56697f` 600: "SENSOR MODULES".
- Chip row `flex-wrap gap:6px`. Five chips: **All, Nav, Perception, Drive, System** with `onClick={on.f_all/f_nav/f_perc/f_drive/f_sys}`.
- Each chip renders two variants via `sc-if`: **active** (`fil.<k>`) = bg `rgba(34,211,238,0.12)` border `rgba(34,211,238,0.3)` text `#67e8f9`; **inactive** (`filn.<k>`) = bg `#0c1626` border `#16283f` text `#7d93ad`. Both: Mono 11px, `padding:5px 11px`, r7.
- Default active = All.

### 3b. Sensor-row list (`flex:1; overflow-y:auto; padding:4px 10px 16px`)
Grouping headers (rendered when `secVis.<cat>`): 9.5px letter-spacing 1.5px `#42566b` 600, `padding:12px 6px 6px`:
- **NAVIGATION** (`secVis.nav`) → rows: gnss, imu
- **PERCEPTION** (`secVis.perc`) → camera, lidar, radar, sonar
- **DRIVE** (`secVis.drive`) → prop
- **SYSTEM** (`secVis.sys`) → power, comms, system, log

Each **row** (rendered when `rowVis.<key>`, `onClick={on.<key>}`): `position:relative; flex; gap:10px; padding:9px 12px; r9; cursor:pointer; margin-bottom:2px`, hover bg `#0e1a2c`. Contains:
- **Active left-bar** (only when `show.<key>`): `position:absolute; left:0; top:8px; bottom:8px; width:3px; r3; background:#22d3ee`.
- **Status dot** `8px` r50% with `box-shadow:0 0 7px <c>`. Color semantics: `#34d399` (nominal — all rows except radar) / `#fbbf24` (warning — radar only). (Red `#f87171` would be fault though none shown.)
- **Label block** (`flex:1`): name 12.5px 600; device subtitle Mono 10px `#56697f`.
- **Eye toggle SVG** (15px): when `show.<key>` → open-eye stroke `#22d3ee`; when `hide.<key>` (= `!show`) → eye-off (path + `M2 2l20 20` slash) stroke `#3a4a5c`.

Row labels / subtitles (mockup device names; real devices in bag-reference.md §“Sensors — device confirmation”):
| key | label | subtitle |
|---|---|---|
| gnss | GNSS / RTK | EVK-F9P · MA752 |
| imu | IMU / AHRS | 3DM-GX3-25 |
| camera | Stereo Camera | OAK-D S2 |
| lidar | LiDAR | Ouster OS0 |
| radar | Radar (amber dot) | ARS548 RDI |
| sonar | Echosounder | Ping2 |
| prop | Propulsion | 2 Motor · 2 Thruster |
| power | Power / Inverter | NTS-300-148 |
| comms | Comms / Link | Wi-Fi · LTE |
| system | Compute | Jetson · PCAN · CAN-A |
| log | Message Stream | Raw MCAP |

### 3c. Sidebar footer (`padding:11px 16px`, border-top `#13243a`)
- Status line: `7px` dot `#34d399` glow + Mono 10.5px `#5b6f86` "17 / 17 sensors nominal". (Real: derive a sensor-count from the live connectivity flags; do not hard-code 17.)
- Hint line: 6-dot drag-grip SVG (11px, `#3a4f63`) + Mono 9.5px `#3a4f63` "drag cards to rearrange".

Sidebar consumes: `fil.*`, `filn.*`, `secVis.*`, `rowVis.*`, `show.*`, `hide.*`, `on.f_*`, `on.<key>`.

---

## 4. Main grid  (`<main>` flex:1, overflow-y:auto, padding:16px)
Inner: `display:flex; flex-wrap:wrap; gap:14px; align-content:flex-start`.

**Every card** is a `<section draggable="true" data-key="<key>">` with `onDragStart/onDragOver/onDrop/onDragEnd={on.drag*}`, wrapped in `sc-if={show.<key>}`. Shared style: `display:flex; flex-direction:column; background:linear-gradient(180deg,#0c1525,#0a1120); border:1px solid #16283f; border-radius:14px; overflow:hidden; order:{{ord.<key>}}`. Per-card `flex`/`min-width` below.

**Every card header**: `flex; gap:9px; padding:11px 14px; border-bottom:#13243a; background:linear-gradient(180deg,#0e1626,#0b1322)`. Contains in order: (a) **drag-grip** 6-dot SVG `9×15` fill `#32465c` `cursor:grab`; (b) **icon tile** `30×30` r8, bg/border/color = card accent at 0.08/0.18–0.2 alpha, holds 16px stroke icon; (c) **title block** (`flex:1`): Space Grotesk 600 13.5px `#eaf3fb` title + Mono 10.5px `#5b6f86` subtitle; (d) optional **status badge**; (e) optional inline control; (f) **topic chip**: Mono 10px `#5b6f86`, bg `#0a1322`, border `#16283f`, `padding:3px 7px`, r6.

### 4.1 GNSS — `gnss`  · `flex:2.2 1 460px; min-width:380px`
- Icon: cyan globe (circle r9 + meridians). Title "GNSS / RTK Positioning", subtitle "u-blox EVK-F9P · Antenna MA752 · Maya W161".
- Status badge "RTK FIX": bg `rgba(52,211,153,0.1)` border `rgba(52,211,153,0.25)`, 6px `#34d399` dot, Mono 10px `#6ee7b7`. Topic chip `/gnss/fix`. (Real: bind to `/gps/fix`; show "NO FIX" red badge when `status.status < 0` — first sample is NO_FIX.)
- Body `flex; min-height:300px`: **map panel** (`flex:1`, bg `#070e1a`, border-right) + **stats column** (`width:170px`, bg `#0a1120`, `padding:12px`).
- Map SVG viewBox `0 0 640 300` slice: grid `<pattern>` 40px; full track `path d={gnss.full}` stroke `#1f3b56` dash "3 4"; traveled `path d={gnss.traveled}` stroke `#22d3ee` 2.2; start marker `circle cx={gnss.x0} cy={gnss.y0} r4` stroke `#34d399`; vessel group `translate({gnss.mx} {gnss.my})` = halo circle + arrowhead `M0 -8 L5 7 L0 4 L-5 7 Z` fill `#22d3ee` `rotate({gnss.hdg})`.
- Map overlays: scale bar "50 m" bottom-left; "ANPING BAY · TAINAN / Lawnmower survey grid" top-right.
- Stats cards (each bg `#0a1322` border `#13243a` r9, label 9px `#56697f` 600 + Mono 14px value): LATITUDE `{gnss.lat}°N`, LONGITUDE `{gnss.lon}°E`, then 2-col rows: SOG `{gnss.sog}` (`#22d3ee`)+`{gnss.sogUnit}` / COG `{gnss.cog}°`; SATS `{gnss.sats}` (`#34d399`) / HDOP `{gnss.hdop}`.
- Consumes: `gnss.full, traveled, x0, y0, mx, my, hdg, lat, lon, sog, sogUnit, cog, sats, hdop`. (SOG/COG derived from `/gps/fix` deltas — `/gps/vel` is empty; see bag-reference.md §7.)

### 4.2 Stereo Camera — `camera`  · `flex:1.5 1 360px; min-width:320px`
- Icon: cyan camera. Title "Stereo Camera", subtitle "Luxonis OAK-D S2 · RGB + depth". Topic chip `/oakd/rgb`. (No status badge.) (Real topics: `/camera/view/image/compressed` or `/camera/image_raw/compressed`.)
- Body (`flex:1; min-height:230px`, bg `linear-gradient(160deg,#16324a,#0c1e30 55%,#0a1626)`):
  - Scanline overlay strip (`height:60px` gradient `rgba(34,211,238,0.12)`→transparent, `animation:scan 4.5s linear infinite`); horizontal scanline texture `repeating-linear-gradient`.
  - Horizon SVG (water curve), center reticle SVG `34×34`.
  - **Detection boxes** via `sc-for list={cam.dets} as=d`: absolute `left={d.left} top={d.top} width={d.wd} height={d.ht}; border:1.5px solid {d.color}; r3`, with label tag `{d.label} {d.conf}%` (bg `{d.color}`, text `#06121e`, Mono 9px). (Real: the bag has no 2D-detection topic → omit boxes or use the annotated `/camera/view` stream; do NOT fabricate boxes.)
  - Overlays: top-left "1280×800 · 29.9 fps"; top-right DETECT badge (red recpulse dot + `#f3b0b0`).
- Footer stat strip (3 cells, bg `#0a1120`, gap 1px on `#13243a`): EXPOSURE `{cam.exp} ms`, DISPARITY `{cam.disp} px`, OBJECTS `{cam.count}` (`#22d3ee`).
- Consumes: `cam.dets[{left,top,wd,ht,color,label,conf}], cam.exp, cam.disp, cam.count`.

### 4.3 IMU / AHRS — `imu`  · `flex:1.3 1 330px; min-width:300px`
- Icon: cyan gyroscope (circle + 2 rotated ellipses). Title "IMU / AHRS", subtitle "MicroStrain 3DM-GX3-25". Topic chip `/imu/data`.
- Body `padding:13px; flex column; gap:12px`:
  - **Artificial horizon** (`118×118` circle, border `#1c3047`, bg `#0a1626`): SVG group `rotate({imu.rollNeg} 59 59)` → inner group `translate(0 {imu.pitchPx})` → sky rect `#2a6da8`, ground rect `#7a5638`, horizon line `#eaf3fb`, two pitch ladder lines. Fixed aircraft overlay: amber triangle `M59 8 L55 16 L63 16 Z`, wings + center dot `#fbbf24`.
  - **Attitude readouts** (`flex:1`, 3 rows bg `#0a1322` border `#13243a` r8): ROLL `{imu.roll}°` (`#22d3ee`), PITCH `{imu.pitch}°` (`#2dd4bf`), YAW `{imu.yaw}°` (`#dce8f5`). Labels 10px `#56697f`, values Mono 14px. (Real: `/imu/rpy`, **degrees**.)
  - **Accel chart**: header "ACCELERATION m/s²" + legend (X cyan / Y green / Z amber). SVG viewBox `0 0 300 70`: midline + three paths `d={charts.ax/ay/az}` strokes `#22d3ee`/`#34d399`/`#fbbf24` 1.3 `vector-effect:non-scaling-stroke`. (Real accel: `/lidar/imu` — `/imu/data` accel is zeroed; see bag-reference.md §7.)
- Consumes: `imu.rollNeg, pitchPx, roll, pitch, yaw`, `charts.ax, ay, az`.

### 4.4 LiDAR — `lidar`  · `flex:1.4 1 340px; min-width:320px`  (violet accent, 3D/2D toggle)
- Icon: violet concentric circles (r2/r6/r10). Title "LiDAR Point Cloud", subtitle "Ouster OS0 · 128ch". Topic chip `/os0/points`. (Real: `/lidar/points`, OS-0-32.) **In the live app this card hosts the unified 3D hero scene — see design.md §3.**
- **Mode toggle** in header (bg `#0a1322` border `#16283f` r7, 2px pad): two buttons `onClick={on.lidar3d}` / `{on.lidar2d}`. Active variant (`lidar.is3d`/`lidar.is2d`): bg `rgba(167,139,250,0.2)` text `#c4b5fd`; inactive: text `#5b6f86`. Mono 10px.
- **3D body** (`sc-if={lidar.is3d}`, `flex:1; min-height:250px`, bg `radial-gradient(ellipse at 50% 28%,#0d1c30,#070e1a)`): SVG `0 0 300 220` slice with perspective floor grid lines + horizon line `rgba(34,211,238,0.16)`; points `sc-for list={lidar.p3} as=p` → `circle cx={p.x} cy={p.y} r={p.r} fill={p.c} opacity={p.o}`; vessel arrow at `translate(150 200)`. Overlays: "3D · {lidar.count} returns · 10 Hz", "perspective · colour = height", legend (water `#1f8fb0` / low `#34d399` / tall `#fbbf24`). (Live app replaces the synthetic SVG points with a real three/R3F `<Canvas>`.)
- **2D body** (`sc-if={lidar.is2d}`, bg `radial-gradient(circle at 50% 50%,#0a1626,#070e1a)`): SVG `0 0 200 200`: range rings r25/50/75/98, crosshair axes; **sweep line** `line ... transform=rotate({lidar.sweep} 100 100)` stroke `rgba(34,211,238,0.4)`; points `sc-for list={lidar.pts} as=p` → `circle r1.3 fill={p.c}`; vessel arrow; "37m"/"50m" labels. Overlay: "2D top-down · {lidar.count} returns · nearest {lidar.nearest} m".
- Consumes: `lidar.is3d, is2d, p3[{x,y,r,c,o}], pts[{x,y,c}], sweep, count, nearest`.

### 4.5 Radar — `radar`  · `flex:1 1 280px; min-width:270px`  (amber accent)
- Icon: amber radar arcs. Title "Radar Tracking", subtitle "Continental ARS548 RDI". Topic chip `/radar/objects`. (Real: `/radar/PointCloudDetection`; the fused view lives in the 3D hero — this is the separate BEV card.)
- Body (`flex:1; min-height:230px`, bg `radial-gradient(circle at 50% 100%,#0a1626,#070e1a)`, align-items flex-end): SVG `0 0 200 195`: FOV wedge `M100 185 L18 35 A170 170 0 0 1 182 35 Z` fill `rgba(251,191,36,0.03)`; range arcs; center axis; tracks `sc-for list={radar.det} as=r` → `g translate({r.x} {r.y})` = rotated diamond (rect stroke `{r.c}`) + dot; vessel arrow `#fbbf24`; "80m" label.
- Overlays: top-left "{radar.count} tracks"; top-right "nearest {radar.near} m" (`#fbbf24`) / "{radar.nearV} m/s" (`#7d93ad`).
- Consumes: `radar.det[{x,y,c}], radar.count, near, nearV`.

### 4.6 Echosounder — `sonar`  · `flex:1.3 1 320px; min-width:300px`  (teal accent)
- Icon: teal sonar waves. Title "Echosounder / Bathymetry", subtitle "Blue Robotics Ping2". Topic chip `/ping2/range`. (Real: `/sonar/range`, single-beam — label "range", NOT bathymetry; see bag-reference.md §7.)
- Body `flex; min-height:200px`: **left stats col** (`width:118px`, border-right) + **profile panel** (`flex:1`, bg `linear-gradient(180deg,#0c2230,#0a1626)`).
  - Stats: DEPTH big = Space Grotesk 600 30px `#2dd4bf` `{sonar.depth}` + "meters"; row MIN `{sonar.min}` / TEMP `{sonar.temp}°`; conf line = green dot + `{sonar.conf}% conf` (`#6ee7b7`).
  - Profile SVG `0 0 300 200` (non-scaling): seabed area `path d={charts.sonarArea}` fill `rgba(122,86,56,0.4)`; line `path d={charts.sonarLine}` stroke `#e8b07a` 1.5. Depth labels "0 m"/"28 m"; "seabed profile · {play.window}s". (Real: render as a rolling single-beam range trace, not a seabed cross-section.)
- Consumes: `sonar.depth, min, temp, conf`, `charts.sonarArea, sonarLine`, `play.window`.

### 4.7 Propulsion — `prop`  · `flex:2 1 460px; min-width:420px`  (blue icon)
- Icon: blue propeller. Title "Propulsion · 2 Motor + 2 Thruster", subtitle "EZkontrol · EZ-X20 · AQ1020 · TRC-012". Topic chip `/motor/status`. (Real: `/usv/telemetry` JSON — field semantics in bag-reference.md §8.)
- Body `padding:13px; flex; gap:12px`: **thrust-map SVG col** (`width:120px`, bg `#0a1322` border r10) + **gauges col** (`flex:1`).
  - Thrust-map SVG (`118×184`): hull outline; "BOW"; side thrusters = horizontal lines from x37→`{prop.sidePx1}` and x81→`{prop.sidePx2}` stroke `#a78bfa` 3.5; rear motors = vertical lines y162→`{prop.rearPy}` (`#22d3ee`) and y162→`{prop.rearSy}` (`#34d399`); dots. Overlays "THRUST MAP" / "▲ {prop.throttle}% throttle".
  - Four gauge cards (bg `#0a1322` border `#13243a` r9) in 2×2: **REAR·PORT** dot `#22d3ee` `{prop.rearP} rpm` bar width `{prop.rearPw}` + "`{prop.rearPcur} A · EZ-X20`" (real: `om1_rpm`/`om1_cur`); **REAR·STBD** `#34d399` `{prop.rearS}`/`rearSw`/`rearScur`·EZ-X20 (real: `om2_*`); **SIDE·PORT** `#a78bfa` `{prop.sideP}`/`sidePw`/`sidePcur`·AQ1020 (real: `target_side_left_pwm`); **SIDE·STBD** `#a78bfa` `{prop.sideS}`/`sideSw`/`sideScur`·AQ1020 (real: `target_side_right_pwm`). (rpm value `#dce8f5` Mono 15px; bar track `#13243a` height 4px.)
  - RPM chart card: "REAR MOTOR RPM · {play.window}s" + SVG path `d={charts.rpm}` stroke `#22d3ee`.
- Consumes: `prop.sidePx1, sidePx2, rearPy, rearSy, throttle, rearP/S, sideP/S, rearPw/Sw, sidePw/Sw, rearPcur/Scur, sidePcur/Scur`, `charts.rpm`, `play.window`.

### 4.8 Power / Inverter — `power`  · `flex:1 1 250px; min-width:240px`  (orange icon)
- Icon: orange lightning bolt. Title "Power / Inverter", subtitle "NTS-300-148". Topic chip `/power`. (Real: `/usv/telemetry` JSON — `bms_v`, `bms_c` (−1000 A offset), `temp_c`, `temp_m`.)
- Body `padding:13px; flex column; gap:9px`:
  - 2×2 stat cards: DC BUS `{power.dcV} V` (`#22d3ee`), AC OUT `{power.acV} V` (`#dce8f5`), CURRENT `{power.cur} A` (`#fbbf24`), TEMP `{power.temp} °C` (`#dce8f5`). Mono 15px values. (No AC-out telemetry in bag → render "n/a".)
  - INVERTER LOAD card: label + `{power.load}%` (`#fb923c`); bar track `#13243a` height 7px, fill width `{power.loadW}` `background:linear-gradient(90deg,#34d399,#fbbf24)`.
  - DC BUS V chart: SVG path `d={charts.volt}` stroke `#22d3ee`.
- Consumes: `power.dcV, acV, cur, temp, load, loadW`, `charts.volt`.

### 4.9 Comms / Link — `comms`  · `flex:1.3 1 320px; min-width:300px`  (green icon)
- Icon: green wifi. Title "Comms / Telemetry Link", subtitle "Wi-Fi 802.11ac · LTE Cat-12". Topic chip `/comms/link`. (Real: `/wifi/{signal_dbm,quality_pct,bitrate_mbps,iface}` — Wi-Fi only; no LTE topic → mark LTE n/a.)
- Body `padding:13px; flex column; gap:9px`:
  - **Active uplink card**: 4-bar SVG `40×26` (fills `{comms.ac1..4}`); `{comms.active}` (Space Grotesk 16px) + "ACTIVE UPLINK" pill (bg `#34d399` text `#06121e`); "{comms.bars}/4 bars · {comms.aRssi} dBm"; right RTT `{comms.lat}` (`#22d3ee` 18px) + "ms RTT".
  - **Two link cards** (Wi-Fi / LTE): each has active left-bar (`sc-if={comms.wifiActive}` / `{comms.lteActive}`, `#34d399`), an icon, name + SSID, a small 4-bar SVG `22×15` (fills `{comms.wc1..4}` / `{comms.lc1..4}`), and `{comms.wifiRssi}`/`{comms.lteRssi}` dBm. Wi-Fi SSID "NCKU-USV-5G", LTE "Chunghwa B3".
  - Bottom row: ↓ DOWN `{comms.down} Mbps` (`#22d3ee`), ↑ UP `{comms.up} Mbps` (`#34d399`), SIGNAL chart "SIGNAL · {play.window}s" + path `d={charts.sig}` stroke `#34d399`.
- Consumes: `comms.ac1..4, active, bars, aRssi, lat, wifiActive, lteActive, wc1..4, lc1..4, wifiRssi, lteRssi, down, up`, `charts.sig`, `play.window`.

### 4.10 Compute & Bus — `system`  · `flex:1 1 270px; min-width:260px`  (green icon)
- Icon: green chip. Title "Compute & Bus", subtitle "NVIDIA Jetson · PCAN-USB · USB-CAN-A". Topic chip `/diag`. (Real: there is NO CPU/GPU/RAM telemetry in the bag → show CAN/IMU/connectivity health from `/usv/telemetry` flags and render CPU/GPU/RAM as "n/a"; see design.md §4.)
- Body `padding:13px; flex column; gap:9px`:
  - 4 labeled meter rows (label 38px Mono + track `#13243a` height 7px + value): **CPU** `{sys.cpuW}`/`{sys.cpu}%` fill `#22d3ee`; **GPU** `{sys.gpuW}`/`{sys.gpu}%` `#34d399`; **RAM** `{sys.ramW}`/`{sys.ram}G` `#a78bfa`; **TEMP** `{sys.tempW}`/`{sys.temp}°` `#fbbf24`.
  - 2 cards: CAN1 PCAN `{sys.can1}%`, CAN2 CAN-A `{sys.can2}%`. (Real: drive from `can_connected` / bus flags.)
  - 3 status pills (bg `rgba(52,211,153,0.08)`): "ETH YD-100 UP", "PCAN UP", "CAN-A UP" (green dot + `#6ee7b7`).
- Consumes: `sys.cpuW, cpu, gpuW, gpu, ramW, ram, tempW, temp, can1, can2`.

### 4.11 Raw Message Stream — `log`  · `flex:100 1 100%; min-width:100%`  (full-width, slate icon)
- Icon: slate list lines. Title "Raw Message Stream", subtitle "MCAP deserialized · 57 topics" (mockup says 38; bind to real count). Header right: Mono `{log.rate} msg/s` (`#7d93ad`).
- **Column header grid** `grid-template-columns:120px 200px 180px 90px 1fr; padding:7px 14px; border-bottom`: LOG TIME / TOPIC / TYPE / SIZE / PAYLOAD (Mono 9.5px `#56697f`).
- **Rows** `sc-for list={log.rows} as=m` same grid, Mono 11px, per-row border `rgba(19,36,58,0.5)`: `{m.t}` (`#5b6f86`), `{m.topic}` (color `{m.color}`), `{m.type}` (`#8095ad`), `{m.size}` (`#56697f`), `{m.payload}` (`#7d93ad`, ellipsis nowrap).
- Consumes: `log.rate, log.rows[{t,topic,type,size,color,payload}]`. (Real: last ~13 messages with `logTime ≤ tNs` across all channels; topic color from `topics.ts`.)

---

## 5. Footer — transport + scrubber + markers  (`<footer>` border-top, padding `11px 18px`)

### Row 1 (`flex; gap:16px; align-items:center`)
- **Transport buttons** (`gap:7px`):
  - `restart` (`on.restart`) — 32×32 r8 bg `#0e1a2c` border `#1c3047`, reload-arrow icon, hover `#13233a`.
  - `back` (`on.back`) — same, prev-skip icon (`M11 5 4 12l7 7zM20 5l-7 7 7 7z`).
  - `play` (`on.play`) — **42×42 r10**, `background:linear-gradient(180deg,#22d3ee,#0e9bb5)`, shadow `0 4px 14px rgba(34,211,238,0.3)`. Icon swaps: `sc-if={play.paused}` → play triangle; `sc-if={play.playing}` → pause bars. Glyph fill `#06121e`.
  - `fwd` (`on.fwd`) — next-skip icon.
  - `speed` (`on.speed`) — min-width 42 r8 button, Mono 12px `#22d3ee`, shows `{play.speed}` (e.g. "1×").
- **Current time** Mono 13px `#22d3ee` min-width 52: `{play.cur}`.
- **Scrubber** (`flex:1; position:relative; padding:9px 0`):
  - Track `onMouseDown={on.scrub}`: `height:8px; bg #0e1a2c; border #1c3047; r5; cursor:pointer`.
  - Fill: absolute left:0, `width:{play.fillW}`, `background:linear-gradient(90deg,#0e7490,#22d3ee)` r5.
  - Playhead: absolute `left:{play.headLeft}; transform:translate(-50%,-50%)`, 15px circle `#22d3ee`, border `2px #061018`, shadow `0 0 10px rgba(34,211,238,0.6)`, `pointer-events:none`.
  - **Markers** `sc-for list={markers} as=k`: absolute `top:2px; left:{k.left}; translateX(-50%)`, a 2px×22px bar `background:{k.color}` opacity .65 (color green/amber by kind). (Real: from `/usv/events` collected in the P3 scan; severity color per bag-reference.md §9.)
- **Duration** Mono 13px `#5b6f86` min-width 48 right: `{play.dur}`.

### Row 2 — legend (`margin-top:7px; padding-left:188px; gap:14px`)
`sc-for list={markers} as=k`: dot `{k.color}` + Mono 10px `#5b6f86` "`{k.tlabel} · {k.label}`".

Footer consumes: `on.restart/back/play/fwd/speed/scrub`, `play.paused, playing, speed, cur, dur, fillW, headLeft`, `markers[{left,color,tlabel,label}]`.

---

## 6. DCLogic — state, generator, handlers (port to zustand)

> **Clock model note.** The mockup's `DCLogic` drives a synthetic clock (`duration=480`, `t` in
> playback-seconds, `setInterval` advancing `t += 0.1*speed`). **The real app does NOT use this
> time model** — it uses the absolute-log-time-ns `bigint` clock store from **tech-notes.md §6 /
> implementation-plan.md P0-T3** (`{tNs, playing, speed, startNs, durationNs}`). Port the
> *interaction model* below (play/pause/speed-cycle/seek/scrub, show/hide, filter, drag-reorder)
> faithfully, but bind it to `tNs`: `play.cur = fmtT(Number(tNs-startNs)/1e9)`,
> `play.dur = fmtT(Number(durationNs)/1e9)`, `headLeft/fillW = Number(tNs-startNs)/Number(durationNs)`.
> The §6a deterministic data generator (`gen()`) is **layout/demo only** — replace every synthetic
> series with the real series store (design.md §4, bag-reference.md). The §6c chart-window helper
> (`win()`, `path()`) and §6e handlers DO port directly.

### Configurable props (defaults)
`loopPlayback` (bool, false), `timeWindowSec` (int 90, 30–180 step 15), `speedUnit` (enum "knots"|"m/s", "knots"), `startTimeSec` (int 156, 0–480). (In the real app, `loopPlayback`/`timeWindowSec`/`speedUnit` carry over; `startTimeSec` is replaced by `startNs`.)

### Constants (mockup demo generator)
`dt=0.5`, `duration=480`, `N=round(480/0.5)=960`, `base={lat:22.9923, lon:120.1601}`, map viewport `VW=640, VH=300, pad=30`.

### State shape (mockup; map to the real stores)
```js
{
  t: startTimeSec ?? 156,            // mockup playback second → real: clockStore.tNs (bigint ns)
  playing: false,
  speed: 1,                          // 1,2,4,8 then wraps to 1
  show: { gnss,imu,camera,lidar,radar,sonar,prop,power,comms,system,log }, // all true
  filter: 'all',                     // 'all'|'nav'|'perc'|'drive'|'sys'
  lidarMode: '3d',                   // '3d'|'2d'
  order: ['gnss','camera','imu','lidar','radar','sonar','prop','power','comms','system','log']
}
```
In the real port: `t`→`clockStore.tNs`; `playing/speed`→`clockStore`; `show/filter/lidarMode/order`→`uiStore`.
Instance refs (non-render): `_iv` (interval), `_dragKey` (current drag source), `idx` (set during render). `markers` and `topics` arrays are static (see §6e). `data` is generated once in constructor (real app: the scanned series store replaces `data`).

### 6a. Deterministic data generation `gen()` → `this.data`  *(mockup demo only — not used in the real app)*
Pseudo-random: `rnd(i,s)= frac(sin(i*12.9898 + s*78.233) * 43758.5453)`.

Path: waypoints `wp=[[0,0],[300,0],[300,40],[0,40],[0,80],[300,80],[300,120],[0,120],[0,160],[300,160],[300,200]]` (lawnmower). Build cumulative segments; for each of N samples, interpolate along total arc-length by `p=i/(N-1)`, add cross-track wobble `sin(i*0.05)*1.4` + jitter. Heading = `atan2(dx,dy)` then recomputed from successive positions; `hdg[0]=hdg[1]`.

Per-sample series generated (all length N) — key formulas (the real app derives these from the bag instead; retained here only so the demo layout is reproducible):
- `spd = 2.6 + 0.5·sin(i·0.03) + jitter` (m/s).
- `roll = -dyaw·0.18 + 2.2·sin(t/6) + jitter`; `pitch = 1.4·sin(t/4.3+1)+jitter`; `yaw=hdg`. `dyaw` = wrapped heading-rate /dt.
- `ax = pitch·0.02 + wave·0.15 + j`; `ay = roll·0.02 + wave·0.3 + j`; `az = 9.81 + wave·0.5 + j`; `wave = sin(t/2.1)·0.6 + sin(t/0.9)·0.25`.
- `depth = 13 + 6·sin(t/40) + 2.5·sin(t/11+2) + j`.
- `throttle = clamp(8,98, 52 + 22·sin(t/55)+8·sin(t/13)+j)`; `motorRpm = max(0, throttle·38 + j)`; `motCur=throttle·0.9+j`.
- `dcV = 48.4 - throttle·0.02 + j`; `acV = 219 + j`; `pCur = 3.5+throttle·0.03+j`; `pTemp = 38+throttle·0.12+t·0.005+j`; `pLoad = clamp(5,96, 30+throttle·0.5+j)`.
- `cpu=clamp(5,98,34+18·sin(t/9)+j)`; `gpu=clamp(5,98,45+30·sin(t/7+1)+j)`; `sysTemp=52+10·sin(t/20)+t·0.006+j`; `ram=7.2+1.8·sin(t/15)+j`; `can1=clamp(5,95,38+12·sin(t/6)+j)`; `can2=clamp(5,95,26+9·sin(t/8+2)+j)`.
- Comms (distance-aware): `dst=hypot(X,Y)`; `wifiRssi = -46 - dst·0.078 - rnd·5`; `lteRssi = -66 - 10·(0.5+0.5·sin(t/60)) - rnd·5`; `netDown=max(3,48+30·sin(t/25)+j)`; `netUp=max(1,12+8·sin(t/18)+j)`; `latency=max(9,36+24·(0.5+0.5·sin(t/22))+j)`.
- Propulsion: `rearP=max(0,motorRpm - dyaw·7 + j)`, `rearS=max(0,motorRpm + dyaw·7 + j)` (differential steering); `man=|dyaw|`; `sideP=clamp(0,1200, man·55 + (dyaw>0?dyaw·38:0)+35+j)`, `sideS=clamp(0,1200, man·55 + (dyaw<0?-dyaw·38:0)+35+j)`.

Map projection: compute X/Y bounds → uniform scale `sc` into `VW/VH` minus padding, centered → arrays `fpx[i], fpy[i]` (Y flipped: `fpy=VH-(...)`). Precompute `full` path string (every 2nd point). Returns the bundle incl. `fpx,fpy,full,minX,minY,sc`.

### 6b. Play loop (`componentDidMount`)  *(mockup; real app uses tech-notes.md §6 driver)*
`setInterval(100ms)`: if not playing, return. `nt = t + 0.1*speed`. If `nt >= duration`: if `loopPlayback` → `nt=0`; else `t=duration, playing=false`. Else `t=nt`. (Real equivalent: advance `tNs += BigInt(round(100e6*speed))`, stop/loop at `startNs+durationNs`.)

### 6c. Window + chart helpers  *(ports directly)*
- `win()` = `timeWindowSec ?? 90` (seconds shown in rolling charts).
- `idx = clamp(0, N-1, round(t/dt))` (mockup; real: binary-search the series store for the sample at `tNs`).
- `path(series, lo, hi, w, h)`: window span `= round(win()/dt)`, `i0 = max(0, idx-span)`; if fewer than 1 sample → `''`. Map `x = (j-i0)/(idx-i0) * w`, `y = clamp(0,h, h - (s[j]-lo)/(hi-lo)*h)`; build `M`/`L` path. **All line charts are right-anchored rolling windows ending at `idx`.** Chart value-ranges (lo/hi): ax/ay ±1.5, az 8.8–10.8, rpm 0–4200, dcV 46–49.5, wifiRssi -86..-42, lteRssi -92..-58. Sonar uses its own loop (W300 H200 DMAX28; depth mapped top-down). (In the real app, MiniChart (tech-notes.md §7) reproduces this rolling-window behavior via uPlot.)

### 6d. `renderVals()` → derived view-model  *(structure ports; values come from real data)*
Returns one object consumed by the template: `{ on, ord, show, hide, rowVis, fil, filn, secVis, gnss, imu, charts, sonar, lidar, radar, cam, prop, power, comms, sys, log, markers, play }`. Cross-cutting derivations:
- `hide[k] = !show[k]`.
- **Category map** `cat = { gnss:'nav', imu:'nav', camera:'perc', lidar:'perc', radar:'perc', sonar:'perc', prop:'drive', power:'sys', comms:'sys', system:'sys', log:'sys' }`.
- `rowVis[k] = (F==='all' || cat[k]===F)`; `fil[k] = F===k`; `filn[k]=!fil[k]`; `secVis = { nav:F∈{all,nav}, perc:F∈{all,perc}, drive:F∈{all,drive}, sys:F∈{all,sys} }`.
- `ord[k] = index of k in state.order` (drives CSS `order`).
- Formatters: `f(v,n)` = `'--'` if null/NaN else `v.toFixed(n??1)`; `fmtT` = `MM:SS`; `fmtMs` = `MM:SS.mmm`.
- GNSS lat/lon (mockup): `lat = base.lat + Y[idx]/111320`, `lon = base.lon + X[idx]/(111320*0.9205)`. `traveled` path = `M fpx[0],fpy[0]` then `L` every 2nd point up to idx. `sats = 14 + round(rnd(idx,2)*2)`, `hdop = 0.7 + rnd(idx,4)*0.3`. SOG converts to knots (`*1.94384`) when `speedUnit==='knots'`. (Real: lat/lon from `/gps/fix`; SOG/COG from fix deltas — bag-reference.md §7.)
- Comms bar logic: `barOf(rssi,lo,hi)=clamp(0,4,round((rssi-lo)/(hi-lo)*4))`; wifi range (-85,-45), lte (-90,-60). `wifiActive = wifiRssi > -74` → drives which is "active" (active uses wifi else lte). `qual(b)= b>=3 #34d399, b>=2 #fbbf24, else #f87171`. `fillBars(b,q)` returns per-bar color = `q` if bar≤b else `#1c3047`. `charts.sig` switches between wifi/lte path by `wifiActive`. (Real: Wi-Fi only; LTE n/a.)
- Lidar 2D (mockup): loop a=0..360 step 4, base radius `86+8·sin(rad·2+idx·0.04)`; carve two obstacle sectors near a=40 (r→~38) and a=305 (r→~30); clamp 14–100; color `r<46 #f87171 : r<70 #fbbf24 : #22d3ee`; `nearest` tracked. `sweep = (t*55)%360`. `count = pts.length*1310`. Lidar 3D: synthetic clusters with perspective + height-ramp.
- Radar (mockup): 7 tracks fanned -42°..; range pulsing; color by closing velocity (`vel<-1 red, |vel|<1 amber, else green`).
- Camera (mockup): 3 base boxes (VESSEL amber .94, BUOY cyan .88, PERSON pink .79) jittered each frame. (Real: no detection topic → omit.)
- Log (mockup): 13 rows; topic `topics[(idx*3+k)%len]`; time `t-k*0.085`; size `40+rnd*2200 B`; payload from `payloadFor(tp,idx,k)`. `rate = round(620+sin(t/8)*40)`. (Real: last ~13 real messages ≤ `tNs`.)
- `markers` mapped to `{left:%, tlabel:MM:SS, label, color: warn?#fbbf24:#34d399}`.
- `play = { cur:fmtT(t), dur:fmtT(480), headLeft:%, fillW:%, speed:speed+'×', playing, paused:!playing, window:win() }` (real: substitute `tNs`/`startNs`/`durationNs`).

### 6e. Handlers (`on`)  *(port these directly to zustand actions)*
- `play: toggle playing`.
- `speed: speed = speed>=8 ? 1 : speed*2` (cycles 1→2→4→8→1).
- `back: t = max(0, t-5)`; `fwd: t = min(duration, t+5)`; `restart: t=0`. (Real: `tNs ± 5e9` clamped to `[startNs, startNs+durationNs]`; restart → `startNs`.)
- `scrub(e)`: rect = track bounds; `set(clientX)` → `p = clamp(0,1,(cx-left)/width)` → `setState({t:p*duration, playing:false})`. Call once with `e.clientX`, then attach `window` `mousemove`→set and `mouseup`→remove both listeners. **Scrubbing pauses playback.** (Real: `tNs = startNs + BigInt(round(p*Number(durationNs)))`.)
- `lidar2d/lidar3d: set lidarMode`.
- **Drag-reorder**: `dragStart` → `_dragKey = data-key`, set dataTransfer effectAllowed/move + text. `dragOver` → `preventDefault`, dropEffect='move'. `drop` → read target `data-key`; if valid and ≠ source, copy `order`, `splice` source out, `splice` it back in **at target's index**, setState. `dragEnd` → clear `_dragKey`.
- **Show/hide**: for each of the 11 keys, `on[k] = () => toggle show[k]`.
- **Filter**: for each of `all,nav,perc,drive,sys`, `on['f_'+k] = () => setState({filter:k})`.

### Static `markers` (mockup, 7) and `topics` (mockup, 10)
> These are the mockup's synthetic demo arrays. **Real markers** come from `/usv/events` (P4-T4);
> **real topic colors** come from `topics.ts` mapping the 57 real topics (implementation-plan.md P1-T3).
> Retained here so the demo layout reproduces.

Markers: `{0 'Recording start' ok}, {34 'Depart Anping harbor' ok}, {128 'Survey grid — leg 1' ok}, {206 'Radar contact — crossing vessel' warn}, {288 'Shoal — depth < 6 m' warn}, {372 'Survey grid — leg 4' ok}, {444 'Return to launch' ok}`.
Topics (tp, ty, color): `/gnss/fix` NavSatFix `#34d399`; `/imu/data` Imu `#22d3ee`; `/os0/points` PointCloud2 `#a78bfa`; `/radar/objects` ObjectList `#fbbf24`; `/ping2/range` Range `#2dd4bf`; `/oakd/detections` Detection2DArray `#f472b6`; `/motor/status` MotorStatus `#60a5fa`; `/comms/link` LinkStatus `#34d399`; `/power/status` BatteryState `#fb923c`; `/diagnostics` DiagArray `#94a3b8`.

---

## Port notes (`.dc.html` → React)
- `{{ x }}` = data binding; `sc-if value={{cond}}` = conditional render (the `hint-placeholder-val` is only a design-time preview hint — ignore at runtime); `sc-for list={{arr}} as={{item}}` = `.map`; `onClick="{{ on.x }}"` etc. = event props. `style-hover="..."` = CSS `:hover` (move to a class/CSS module).
- The whole UI re-derives from `renderVals()` every render — in React this becomes a selector/`useMemo` over the zustand stores (`clockStore.tNs` + `uiStore.{show,filter,lidarMode,order}`) + the once-scanned series store. Drive `tNs` from the 100 ms interval effect (tech-notes.md §6); everything else is pure derivation. Card visibility = `show[key]`; card ordering = CSS `order:ord[key]`; sidebar/filter/section visibility = `rowVis/fil/secVis`.
