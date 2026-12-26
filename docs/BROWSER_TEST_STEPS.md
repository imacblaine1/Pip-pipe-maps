# Browser Test Steps — pip pipe maps 0.4.2

Use this guide on a mobile browser over **HTTPS** or **localhost** to close the acceptance gap from code-only testing. The same checklist is built into the app under the **Tests** tab with local save and plain-text report copy.

## 1. Rendering & alignment
- Open the app at default zoom.
- Confirm Collin (48085), Dallas (48113), and Tarrant (48439) county polygons render with local county name labels.
- Confirm 652 railroad segments (`train_tracks`) align inside the three county boundaries with zero stray external features.
- Confirm bottom-right attribution reads: `U.S. Census Bureau, TIGER/Line (via TIGERweb)`.

## 2. Layer toggles & persistence
- Open **Layers**.
- Toggle **Train tracks** off, then **County lines** off. Confirm immediate removal on the map.
- Tap **Show all** and **Hide all**.
- Leave **Train tracks** off, reload the page, and confirm **Train tracks** remains off.
- Confirm all blocked (TxDOT), terms-pending, and unavailable layers remain disabled and cannot be turned on.

## 3. Feature inspector
- Tap inside any county polygon. Confirm the inspector displays `NAME`, `GEOID`, land/water area (sq mi), internal point, `MTFCC` (`G4020`), and source attribution.
- Tap a railroad corridor line. Confirm the inspector displays line name (or unnamed segment), county, TIGER `OID`, `MTFCC` (`R1011`), and geometry type.
- Close via the close button or `Escape` key.

## 4. Legend
- Open **Legend** and verify each drawn swatch matches the canvas: county fill/stroke, rail corridor line with cross-tie marks (zoom >= 10.5), and local 0.25° graticule.
- Confirm non-cleared layer groups are explicitly listed as not drawn.

## 5. Pack verification, install, delete, and `.gz` import
- Open **Packs** and inspect the `core-ntx` verification receipt (`packHash`, per-file SHA-256 prefix, bytes verified, accepted feature counts).
- Delete `core-ntx`. Confirm the map canvas clears and displays the empty state.
- Install the compressed pack (`core-ntx-gz`, `.gz`). Confirm `DecompressionStream('gzip')` verifies and renders identically.
- (Optional) Use **Import local pack files** to test a modified manifest or a pack declaring `bridges` / `zoning` / `power_grid` — confirm rejection.

## 6. Offline start & airplane mode
- With the app loaded once over HTTPS, confirm the service worker is registered and active.
- Turn on **Airplane mode** on the device.
- Force-close the app and reopen it (or reload).
- Confirm the app shell, bundled MapLibre renderer, icons, and installed packs load with zero external network errors and display the `Offline` header notice.

## 7. Persistent storage
- In **Packs**, check **Device storage** usage and persistence status.
- Tap **Request persistent storage**.
- Close and reopen the browser, confirming installed packs and layer visibility survive.

## 8. Plain HTTP guard check (LAN test)
- If opened on plain `http://` (non-localhost LAN IP on mobile), confirm the on-screen **HTTPS or localhost required** notice appears and Install/Import buttons are disabled.

## 9. Keyboard, screen reader & contrast
- Tab through header, map view controls, sheet tabs, checkboxes, and pack buttons. Confirm visible focus rings (`#1f4e5f`).
- Confirm mobile touch controls are `>= 44px` where primary and single-line.
- Verify outdoor daylight contrast and that no state relies on color alone.
