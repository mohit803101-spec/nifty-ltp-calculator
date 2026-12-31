<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIFTY LTP Calculator</title>
  <script src="https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js"></script>
  <style>
    :root {
      --white: #ffffff;
      --black: #111111;
      --border: #c9cdd2;
      --grid-line: #d4d7dc;
      --itm-bg: #e6e7e9;
      --otm-bg: #ffffff;
      --orange-strike: #f58220;
      --orange-strike-dark: #e06d0b;
      --cell-cyan: #67d6f2;
      --cell-yellow: #fff200;
      --cell-green: #72e672;
      --cell-red: #f8a5a5;
      --red-bar: #e31b1b;
      --green-bar: #5db85b;
      --yellow-banner: #ffd000;
      --imag-red: #dc2626;
      --text: #111827;
      --muted: #52525b;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      font-family: "Segoe UI", Roboto, Arial, Helvetica, sans-serif;
      background: #f5f6f8;
      color: var(--text);
      font-size: 11.5px;
      line-height: 1.22;
      overflow-x: hidden;
    }

    /* ================= 1. TOP WHITE HEADER BAR ================= */
    .ltp-topbar {
      background: var(--white);
      border-bottom: 1px solid var(--border);
      padding: 5px 8px;
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 10px;
      position: sticky;
      top: 0;
      z-index: 50;
    }
    .top-left, .top-right {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .pill-select {
      height: 27px;
      padding: 0 22px 0 9px;
      border-radius: 5px;
      border: 1px solid #000;
      background: #141414;
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      appearance: none;
      background-image: linear-gradient(45deg, transparent 50%, #fff 50%),
                        linear-gradient(135deg, #fff 50%, transparent 50%);
      background-position: calc(100% - 12px) 11px, calc(100% - 7px) 11px;
      background-size: 5px 5px, 5px 5px;
      background-repeat: no-repeat;
    }
    .pill-btn {
      height: 27px;
      padding: 0 9px;
      border-radius: 5px;
      border: 1px solid #222;
      background: #141414;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .pill-btn:hover { opacity: 0.9; }
    .pill-btn.spot-off {
      background: #e5e7eb;
      color: #111;
      border-color: #9ca3af;
    }
    .icon-btn {
      height: 27px;
      min-width: 28px;
      padding: 0 7px;
      border-radius: 5px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #111;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
    }
    .icon-btn:hover { background: #e2e8f0; }
    .icon-btn.blue-btn { background: #0ea5e9; color: #fff; border-color: #0284c7; }
    .icon-btn.orange-btn { background: #f97316; color: #fff; border-color: #ea580c; }

    /* CENTER SCENARIO BANNER */
    .banner-wrap { display: flex; justify-content: center; }
    .scenario-banner {
      padding: 6px 22px;
      border-radius: 6px;
      font-size: 13.5px;
      font-weight: 800;
      letter-spacing: 0.3px;
      cursor: pointer;
      text-align: center;
      white-space: nowrap;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
      user-select: none;
    }
    .scenario-banner:hover { filter: brightness(0.96); }
    .b-red { background: #e51919; color: #ffffff; }
    .b-green { background: #1fa84f; color: #ffffff; }
    .b-yellow { background: var(--yellow-banner); color: #111111; }
    .b-blue { background: #1d4ed8; color: #ffffff; }

    /* ================= 2. BLACK STATUS BAR + MODE TOGGLES ================= */
    .status-row {
      background: #121212;
      color: #ffffff;
      padding: 4px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 11.5px;
      font-weight: 600;
    }
    .status-metrics {
      display: flex;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .st-chip { display: inline-flex; align-items: center; gap: 4px; }
    .st-muted { color: #a1a1aa; font-weight: 500; }
    .st-green { color: #4ade80; font-weight: 700; }
    .st-red { color: #f87171; font-weight: 700; }
    .st-yellow { color: #fde047; font-weight: 700; }

    .mode-controls { display: flex; align-items: center; gap: 5px; }
    .mode-btn {
      height: 22px;
      padding: 0 9px;
      border-radius: 4px;
      border: 1px solid #3f3f46;
      background: #27272a;
      color: #e4e4e7;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .mode-btn.live-active {
      background: #e11d48;
      border-color: #f43f5e;
      color: #fff;
    }
    .mode-btn.tab-active {
      background: #0d9488;
      border-color: #14b8a6;
      color: #fff;
    }

    /* ================= 3. ICONIC DUAL RISK STRIP + CENTER LOT BADGE ================= */
    .risk-bar {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: stretch;
      background: #000;
      border-top: 1px solid #222;
      border-bottom: 1px solid #111;
    }
    .risk-half {
      padding: 5px 10px;
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      gap: 2px;
      text-align: center;
    }
    .risk-left { background: var(--red-bar); }
    .risk-right { background: var(--green-bar); }
    .risk-line {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      flex-wrap: wrap;
      font-size: 12px;
      font-weight: 700;
    }
    .risk-line span { white-space: nowrap; }
    .risk-line .rl-k { font-weight: 600; opacity: 0.94; }
    .risk-line .rl-v { font-weight: 800; }

    .lot-center {
      background: #000000;
      color: #ffffff;
      padding: 0 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
      border-left: 2px solid #fff;
      border-right: 2px solid #fff;
    }

    /* ================= 4. WORKSPACE (CHAIN + RIGHT CHART PANEL) ================= */
    .error-banner {
      display: none;
      margin: 6px 8px;
      padding: 7px 10px;
      background: #fee2e2;
      border: 1px solid #ef4444;
      color: #991b1b;
      font-weight: 700;
      border-radius: 4px;
    }
    .workspace {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      padding: 4px 4px 28px;
    }
    .chain-container {
      flex: 1;
      min-width: 0;
      background: var(--white);
      border: 1px solid var(--border);
    }
    .chain-container.hidden { display: none; }

    /* SUPPORT & RESISTANCE CALLOUT ROW ABOVE TABLE */
    .sr-banner-row {
      display: grid;
      grid-template-columns: 1fr 90px 1fr;
      align-items: center;
      padding: 5px 8px;
      background: #ffffff;
      border-bottom: 1px solid var(--border);
      gap: 6px;
    }
    .sr-side {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .sr-badge-tag {
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 800;
      color: #fff;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .sr-badge-call { background: #dc2626; }
    .sr-badge-put { background: #16a34a; }

    .sr-pill-stack {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
    }
    .sr-main-pill {
      padding: 3px 14px;
      border-radius: 4px;
      font-size: 11.5px;
      font-weight: 800;
      color: #fff;
      letter-spacing: 0.2px;
      text-align: center;
    }
    .sr-res-pill { background: #e11d48; }
    .sr-sup-pill { background: #16a34a; }

    .sr-sub-pill {
      padding: 2px 10px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.2px;
    }
    .sub-bull { background: #5db85b; color: #ffffff; }
    .sub-bear { background: #ef4444; color: #ffffff; }
    .sub-neut { background: #e5e7eb; color: #1f2937; border: 1px solid #cbd5e1; }
    .sr-center-tag { text-align: center; font-size: 10px; font-weight: 800; color: #475569; }

    /* ================= 5. ICONIC OPTION CHAIN TABLE ================= */
    .table-scroll { width: 100%; overflow-x: auto; }
    table.ltp-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      min-width: 980px;
      background: #fff;
    }
    table.ltp-table thead th {
      background: #f3f4f6;
      color: #111827;
      font-size: 10.5px;
      font-weight: 800;
      padding: 6px 2px;
      border: 1px solid var(--grid-line);
      text-align: center;
      white-space: nowrap;
    }
    table.ltp-table thead th.th-strike {
      background: var(--orange-strike);
      color: #ffffff;
      border-color: var(--orange-strike-dark);
      width: 80px;
      font-size: 10.5px;
    }
    table.ltp-table thead th.th-rev { width: 70px; }
    table.ltp-table thead th.th-metric { width: 92px; }
    table.ltp-table thead th.th-oichg { width: 72px; }
    table.ltp-table thead th.th-sm { width: 44px; }

    table.ltp-table tbody td {
      border: 1px solid var(--grid-line);
      padding: 3px 2px;
      text-align: center;
      vertical-align: middle;
      font-variant-numeric: tabular-nums;
      background: var(--otm-bg);
      color: #111827;
    }
    table.ltp-table tbody td.itm { background: var(--itm-bg); }
    table.ltp-table tbody td.c-cyan { background: var(--cell-cyan) !important; color: #000 !important; }
    table.ltp-table tbody td.c-yellow { background: var(--cell-yellow) !important; color: #000 !important; }
    table.ltp-table tbody td.c-green { background: var(--cell-green) !important; color: #052e16 !important; }
    table.ltp-table tbody td.c-red { background: var(--cell-red) !important; color: #450a0a !important; }

    table.ltp-table tbody td.td-strike {
      background: var(--orange-strike) !important;
      color: #ffffff !important;
      font-weight: 800;
      font-size: 12px;
      border-color: #ffffff;
      border-left: 1px solid var(--orange-strike-dark);
      border-right: 1px solid var(--orange-strike-dark);
      cursor: pointer;
    }
    table.ltp-table tbody td.td-strike:hover { background: var(--orange-strike-dark) !important; }

    .v-num { font-size: 11px; font-weight: 700; color: #000; }
    .v-pct { font-size: 10px; font-weight: 700; color: #111; }
    .v-vel { font-size: 9.5px; font-weight: 700; }
    .v-vel.up { color: #15803d; }
    .v-vel.dn { color: #dc2626; }
    .v-vel.zero { color: #6b7280; }

    .acc-tag {
      display: block;
      margin: 2px auto 0;
      padding: 1px 3px;
      border-radius: 2px;
      font-size: 8.6px;
      font-weight: 800;
      line-height: 1.15;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .acc-first { background: #fde68a; color: #7c2d12; border: 1px solid #d97706; }
    .acc-second { background: #e5e7eb; color: #1f2937; border: 1px solid #9ca3af; }

    td.td-rev { cursor: pointer; font-size: 11px; font-weight: 700; color: #111; }
    td.td-rev:hover { background: #e0f2fe !important; }
    .brk-txt { font-size: 10px; font-weight: 700; color: #374151; }
    .ltp-px { font-size: 11px; font-weight: 800; color: #000; }
    .ltp-ch { font-size: 9.5px; font-weight: 700; }
    .pos { color: #15803d; }
    .neg { color: #dc2626; }

    /* ICONIC RED IMAGINARY LINE */
    tr.imag-row td {
      background: #ffffff !important;
      border-left: none !important;
      border-right: none !important;
      border-top: 2.5px solid var(--imag-red) !important;
      border-bottom: 2.5px solid var(--imag-red) !important;
      padding: 2px 1px !important;
      vertical-align: middle;
    }
    .imag-pill {
      display: inline-block;
      padding: 1px 5px;
      border-radius: 3px;
      font-size: 9.5px;
      font-weight: 800;
      white-space: nowrap;
      border: 1px solid #94a3b8;
      background: #ffffff;
      color: #111827;
    }
    .imag-pill.ip-wtt { border-color: #16a34a; color: #15803d; background: #f0fdf4; }
    .imag-pill.ip-wtb { border-color: #dc2626; color: #b91c1c; background: #fef2f2; }
    .imag-spot-btn {
      width: 100%;
      padding: 2px 4px;
      background: #ffffff;
      border: 2px solid var(--imag-red);
      border-radius: 3px;
      color: #111111;
      font-size: 11.5px;
      font-weight: 900;
      cursor: pointer;
    }
    .imag-spot-btn:hover { background: #fef2f2; }

    tr.totals-row td {
      background: #f3f4f6 !important;
      border-top: 2px solid #9ca3af;
      font-weight: 800;
      font-size: 10.5px;
      padding: 5px 2px;
      color: #111;
    }
    tr.totals-row td.tot-center {
      background: var(--orange-strike) !important;
      color: #fff !important;
      font-size: 10px;
    }

    /* ================= 6. RIGHT MAGICAL SPOT LINES CHART PANEL ================= */
    .chart-panel {
      width: 440px;
      flex-shrink: 0;
      background: #ffffff;
      border: 1px solid var(--border);
      display: none;
      flex-direction: column;
      position: sticky;
      top: 42px;
    }
    .chart-panel.open { display: flex; }
    .chart-panel.full-width { width: 100%; flex: 1; }

    .chart-head {
      padding: 6px 8px;
      border-bottom: 1px solid var(--grid-line);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: #f8fafc;
      flex-wrap: wrap;
    }
    .chart-head-title {
      font-size: 11.5px;
      font-weight: 800;
      color: #111;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .ch-pill {
      height: 22px;
      padding: 0 8px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #111827;
      font-size: 10.5px;
      font-weight: 800;
      cursor: pointer;
    }
    .ch-pill.active-live { background: #16a34a; border-color: #15803d; color: #fff; }
    .ch-pill.active-ai { background: #7c3aed; border-color: #6d28d9; color: #fff; }
    .ch-pill.active-lines { background: #111827; border-color: #000; color: #fff; }

    .chart-subbar {
      padding: 5px 8px;
      border-bottom: 1px solid var(--grid-line);
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      background: #ffffff;
    }
    .ch-select {
      height: 23px;
      padding: 0 6px;
      border-radius: 4px;
      border: 1px solid #9ca3af;
      background: #f9fafb;
      color: #111;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .ch-status-tag {
      margin-left: auto;
      font-size: 10px;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 3px;
      background: #eff6ff;
      color: #1d4ed8;
    }

    .chart-canvas-wrap {
      position: relative;
      width: 100%;
      height: 460px;
      background: #ffffff;
    }
    #ltpChartDiv {
      width: 100%;
      height: 100%;
    }
    .ai-banner-overlay {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 10;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 800;
      display: none;
      pointer-events: none;
      box-shadow: 0 1px 4px rgba(0,0,0,0.15);
    }
    .ai-ov-red { background: #fee2e2; color: #991b1b; border: 1px solid #dc2626; }
    .ai-ov-green { background: #dcfce7; color: #166534; border: 1px solid #16a34a; }
    .ai-ov-yellow { background: #fef9c3; color: #854d0e; border: 1px solid #ca8a04; }

    .chart-legend {
      padding: 6px 8px;
      border-top: 1px solid var(--grid-line);
      background: #f8fafc;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 10px;
      font-weight: 700;
    }
    .leg-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #fff;
      border: 1px solid #e2e8f0;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .leg-dot { width: 9px; height: 3px; display: inline-block; }

    /* ================= BOTTOM DARK FOOTER BAR ================= */
    .footer-bar {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      height: 24px;
      background: #111111;
      color: #d4d4d8;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 10px;
      font-size: 10.5px;
      z-index: 45;
      border-top: 1px solid #27272a;
    }

    /* ================= MODALS ================= */
    .modal-bg {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.55);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 120;
      padding: 12px;
    }
    .modal-bg.open { display: flex; }
    .modal-box {
      background: #ffffff;
      border-radius: 6px;
      width: 100%;
      max-width: 820px;
      max-height: 88vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 18px 45px rgba(0, 0, 0, 0.35);
    }
    .modal-box.sm { max-width: 400px; }
    .modal-header {
      padding: 12px 16px 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #e5e7eb;
    }
    .modal-title { font-size: 16px; font-weight: 700; color: #111827; text-align: center; flex: 1; }
    .modal-x { background: none; border: none; font-size: 20px; cursor: pointer; color: #6b7280; line-height: 1; }
    .modal-tabs {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      border-bottom: 1px solid #e5e7eb;
      background: #fafafa;
    }
    .tab-btns { display: flex; gap: 4px; }
    .mtab {
      padding: 9px 14px;
      border: none;
      background: transparent;
      font-size: 11.5px;
      font-weight: 700;
      color: #4b5563;
      cursor: pointer;
      border-bottom: 2.5px solid transparent;
    }
    .mtab.active { color: #16a34a; border-bottom-color: #16a34a; }
    .modal-content { padding: 14px 16px; overflow-y: auto; }
    .modal-footer {
      padding: 8px 16px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .btn-close-blue {
      background: #2563eb;
      color: #fff;
      border: none;
      padding: 6px 16px;
      border-radius: 4px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }

    /* EXACT 4x9 VISUAL COA 1.0 MATRIX TABLE */
    table.coa-grid { width: 100%; border-collapse: collapse; text-align: center; font-size: 11.5px; }
    table.coa-grid th, table.coa-grid td { border: 1.5px solid #cbd5e1; padding: 8px 4px; vertical-align: middle; }
    table.coa-grid th { background: #f8fafc; font-size: 13px; font-weight: 800; color: #111827; }
    table.coa-grid th.coa-col-active { background: #2563eb; color: #ffffff; }
    table.coa-grid td.coa-row-lbl { background: #f8fafc; font-weight: 800; text-align: left; padding-left: 10px; width: 130px; color: #111827; }
    table.coa-grid td.coa-green { background: #16a34a; color: #ffffff; font-weight: 900; font-size: 12.5px; }
    table.coa-grid td.coa-red { background: #dc2626; color: #ffffff; font-weight: 800; font-size: 10px; }
    table.coa-grid td.coa-strong { background: #ffffff; color: #111827; font-weight: 800; }
    table.coa-grid td.coa-arrow { background: #ffffff; font-size: 20px; font-weight: 900; color: #eab308; text-shadow: 0 0 1px #854d0e; }
    table.coa-grid td.coa-active-cell { box-shadow: inset 0 0 0 3px #1d4ed8; }

    table.log-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    table.log-table th { background: #1f2937; color: #ffffff; padding: 7px 6px; text-align: left; font-weight: 700; border: 1px solid #374151; }
    table.log-table td { padding: 6px; border: 1px solid #e5e7eb; color: #111827; }
    table.log-table tbody tr:nth-child(even) { background: #f9fafb; }

    .mp-list { display: flex; flex-direction: column; gap: 6px; }
    .mp-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 12px;
      background: #f3f4f6;
      border-radius: 4px;
      border: 1px solid #e5e7eb;
      font-size: 12.5px;
      font-weight: 700;
    }
    .mp-row .mp-k { color: #4b5563; }
    .setting-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .setting-item input[type="number"] {
      width: 85px;
      height: 30px;
      padding: 0 8px;
      border: 1px solid #9ca3af;
      border-radius: 4px;
      font-weight: 700;
    }

    @media (max-width: 1180px) {
      .workspace { flex-direction: column; }
      .chart-panel { width: 100%; position: static; }
    }
    @media (max-width: 960px) {
      .ltp-topbar { grid-template-columns: 1fr; }
      .risk-bar { grid-template-columns: 1fr; }
      .lot-center { padding: 4px; border-left: none; border-right: none; border-top: 1px solid #fff; border-bottom: 1px solid #fff; }
    }
  </style>
</head>
<body>

  <!-- 1. TOP WHITE HEADER BAR -->
  <header class="ltp-topbar">
    <div class="top-left">
      <select id="symbolSelect" class="pill-select" title="Select NSE Index">
        <option value="NIFTY">NIFTY</option>
        <option value="BANKNIFTY">BANKNIFTY</option>
        <option value="FINNIFTY">FINNIFTY</option>
        <option value="MIDCPNIFTY">MIDCPNIFTY</option>
        <option value="SENSEX">SENSEX</option>
      </select>
      <select id="expirySelect" class="pill-select" title="Select Expiry">
        <option value="">Loading...</option>
      </select>
      <button id="spotToggleBtn" class="pill-btn" title="Toggle SPOT Reversals vs Option LTP">SPOT</button>
    </div>

    <div class="banner-wrap">
      <div id="scenarioBanner" class="scenario-banner b-blue" title="Click to open COA 1.0 Matrix & Shift Logs">
        NIFTY — LOADING LTP CALCULATOR...
      </div>
    </div>

    <div class="top-right">
      <button id="scalperBtn" class="icon-btn blue-btn" title="Scalper Settings (2026 Accretion)">⚙ Scalper</button>
      <button id="compareBtn" class="icon-btn orange-btn" title="Compare Mode (Step 7)">Compare</button>
      <button id="refreshBtn" class="icon-btn" title="Force Refresh Now">↻</button>
    </div>
  </header>

  <!-- 2. BLACK STATUS BAR + MODE BUTTONS -->
  <div class="status-row">
    <div class="status-metrics">
      <span class="st-chip">
        <span class="st-muted">Today</span>
        <span id="istClock">--:--:--</span>
      </span>
      <span class="st-chip">
        <span class="st-muted">Time to Expiry :</span>
        <span id="expiryCountdown" class="st-yellow">--</span>
      </span>
      <span class="st-chip">
        <span class="st-muted">Spot :</span>
        <span id="subSpot" class="st-green">--</span>
      </span>
      <span class="st-chip">
        <span class="st-muted">Scalper :</span>
        <span id="scalperBadge" class="st-yellow">ON ≥0%</span>
      </span>
    </div>

    <div class="mode-controls">
      <button id="liveToggleBtn" class="mode-btn live-active" title="Toggle 5s Auto-Refresh">Live</button>
      <button id="historicalBtn" class="mode-btn" title="Historical Playback (Step 7)">Historical</button>
      <button id="chainBtn" class="mode-btn tab-active" title="Show/Hide Option Chain">Chain</button>
      <button id="candleBtn" class="mode-btn tab-active" title="Show/Hide 6 Magical SPOT Lines Chart">Candles</button>
    </div>
  </div>

  <!-- 3. ICONIC DUAL RISK STRIP + CENTER BLACK LOT BADGE -->
  <section class="risk-bar">
    <div class="risk-half risk-left">
      <div class="risk-line">
        <span><span class="rl-k">Risky :</span> <span id="resRisky" class="rl-v">--</span></span>
        <span><span class="rl-k">Moderate :</span> <span id="resModerate" class="rl-v">--</span></span>
        <span><span class="rl-k">Max Pain :</span> <span id="resMaxPain" class="rl-v">--</span></span>
      </div>
      <div class="risk-line">
        <span><span class="rl-k">Max Gain :</span> <span id="resMaxGain" class="rl-v">--</span></span>
      </div>
    </div>

    <div id="lotBadge" class="lot-center">LOT : --</div>

    <div class="risk-half risk-right">
      <div class="risk-line">
        <span><span class="rl-k">Risky :</span> <span id="supRisky" class="rl-v">--</span></span>
        <span><span class="rl-k">Moderate :</span> <span id="supModerate" class="rl-v">--</span></span>
        <span><span class="rl-k">Max Pain :</span> <span id="supMaxPain" class="rl-v">--</span></span>
      </div>
      <div class="risk-line">
        <span><span class="rl-k">Max Gain :</span> <span id="supMaxGain" class="rl-v">--</span></span>
      </div>
    </div>
  </section>

  <div id="errorBanner" class="error-banner"></div>

  <!-- 4. WORKSPACE: OPTION CHAIN + LIVE MAGICAL LINES CANDLESTICK CHART -->
  <main class="workspace">
    <section id="chainContainer" class="chain-container">
      <!-- RESISTANCE & SUPPORT HEADER CALLOUTS -->
      <div class="sr-banner-row">
        <div class="sr-side">
          <span class="sr-badge-tag sr-badge-call">CALL SIDE</span>
          <div class="sr-pill-stack">
            <div id="resMainPill" class="sr-main-pill sr-res-pill">RESISTANCE --</div>
            <div id="resSubPill" class="sr-sub-pill sub-neut">STABLE STRONG</div>
          </div>
        </div>

        <div class="sr-center-tag">
          <div>ATM</div>
          <div id="atmValue" style="color:#ea580c;font-size:11.5px;">--</div>
        </div>

        <div class="sr-side">
          <div class="sr-pill-stack">
            <div id="supMainPill" class="sr-main-pill sr-sup-pill">SUPPORT --</div>
            <div id="supSubPill" class="sr-sub-pill sub-neut">STABLE STRONG</div>
          </div>
          <span class="sr-badge-tag sr-badge-put">PUT SIDE</span>
        </div>
      </div>

      <!-- OPTION CHAIN TABLE -->
      <div class="table-scroll">
        <table class="ltp-table">
          <thead>
            <tr>
              <th class="th-sm">PCR_OI</th>
              <th class="th-sm">PCR_V</th>
              <th class="th-sm">TV</th>
              <th class="th-sm">IV</th>
              <th class="th-oichg">OI Chg</th>
              <th class="th-metric">OI</th>
              <th class="th-metric">VOLUME</th>
              <th id="thCallRev" class="th-rev">S-REVERSAL</th>
              <th class="th-strike">ATM → STRIKE</th>
              <th id="thPutRev" class="th-rev">R-REVERSAL</th>
              <th class="th-metric">VOLUME</th>
              <th class="th-metric">OI</th>
              <th class="th-oichg">OI Chg</th>
              <th class="th-sm">IV</th>
              <th class="th-sm">TV</th>
              <th class="th-sm">LTP</th>
            </tr>
          </thead>
          <tbody id="chainBody">
            <tr>
              <td colspan="16" style="padding:36px;color:#52525b;font-weight:700;">
                Loading live NSE Option Chain from Upstox...
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- RIGHT CANDLESTICK CHART PANEL (LIVE + AI LTP + SET D) -->
    <aside id="chartPanel" class="chart-panel open">
      <div class="chart-head">
        <span class="chart-head-title">
          <button id="lineCountBtn" class="ch-pill active-lines" title="Toggle 4 vs 6 Magical SPOT Lines">6 Lines</button>
          Magical SPOT Lines
        </span>
        <div style="display:flex;gap:4px;">
          <button id="chartLiveBtn" class="ch-pill active-live">Live</button>
          <button id="chartAiBtn" class="ch-pill">AI LTP</button>
        </div>
      </div>

      <div class="chart-subbar">
        <select id="tfSelect" class="ch-select" title="Candle Timeframe">
          <option value="1">1Min</option>
          <option value="3">3Min</option>
          <option value="5" selected>5Min</option>
          <option value="15">15Min</option>
        </select>

        <select id="daysSelect" class="ch-select" title="Trading Sessions">
          <option value="1" selected>1D</option>
          <option value="2">2D</option>
          <option value="5">5D</option>
        </select>

        <select id="setDSelect" class="ch-select" title="SET D Diversion-to-Diversion Scalping Lines">
          <option value="0" selected>SET D: OFF</option>
          <option value="1">SET D: D1</option>
          <option value="2">SET D: D2</option>
          <option value="3">SET D: D3</option>
        </select>

        <span id="chartSessionTag" class="ch-status-tag">Loading...</span>
      </div>

      <div class="chart-canvas-wrap">
        <div id="aiOverlay" class="ai-banner-overlay"></div>
        <div id="ltpChartDiv"></div>
      </div>

      <div id="chartLegend" class="chart-legend"></div>
    </aside>
  </main>

  <!-- BOTTOM DARK STATUS FOOTER -->
  <footer class="footer-bar">
    <span>Pure NSE LTP Calculator — Upstox Real-Time Feed</span>
    <span id="redisFooter">Redis: Checking...</span>
  </footer>

  <!-- ================= 3-TAB COA 1.0 & SHIFT LOG MODAL ================= -->
  <div id="coaModal" class="modal-bg">
    <div class="modal-box">
      <div class="modal-header">
        <div id="coaModalTitle" class="modal-title">LTP Calculator</div>
        <button class="modal-x" data-close="coaModal">×</button>
      </div>
      <div class="modal-tabs">
        <div class="tab-btns">
          <button id="tabBtnScenario" class="mtab active" data-tab="paneScenario">COA 1.0 SCENARIO</button>
          <button class="mtab" data-tab="paneRes">RESISTANCE</button>
          <button class="mtab" data-tab="paneSup">SUPPORT</button>
        </div>
        <span id="coaClock" style="font-size:11px;font-weight:700;color:#4b5563;">Today --</span>
      </div>
      <div class="modal-content">
        <div id="paneScenario" class="mpane">
          <table class="coa-grid" id="coaGridTable"></table>
        </div>
        <div id="paneRes" class="mpane" style="display:none;">
          <table class="log-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Spot price</th>
                <th>Spot Reversal</th>
                <th>Resistance</th>
                <th>Shift</th>
                <th>Direction</th>
              </tr>
            </thead>
            <tbody id="resLogBody"></tbody>
          </table>
        </div>
        <div id="paneSup" class="mpane" style="display:none;">
          <table class="log-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Spot price</th>
                <th>Spot Reversal</th>
                <th>Support</th>
                <th>Shift</th>
                <th>Direction</th>
              </tr>
            </thead>
            <tbody id="supLogBody"></tbody>
          </table>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-close-blue" data-close="coaModal">CLOSE</button>
      </div>
    </div>
  </div>

  <!-- ================= SCALPER SETTINGS MODAL ================= -->
  <div id="scalperModal" class="modal-bg">
    <div class="modal-box sm">
      <div class="modal-header">
        <div class="modal-title" style="font-size:14px;">Scalper Settings (2026 Accretion)</div>
        <button class="modal-x" data-close="scalperModal">×</button>
      </div>
      <div class="modal-content">
        <div class="setting-item">
          <div>
            <strong>Scalper Mode</strong>
            <div style="font-size:10.5px;color:#6b7280;">Display +X% 1st &amp; 2nd Highest accretion badges</div>
          </div>
          <input type="checkbox" id="scalperModeInput" style="width:18px;height:18px;cursor:pointer;" />
        </div>
        <div class="setting-item">
          <div>
            <strong>Threshold Volume Percentage (%)</strong>
            <div style="font-size:10.5px;color:#6b7280;">Minimum addition % to trigger pill (0, 50, 100...)</div>
          </div>
          <input type="number" id="scalperThresholdInput" min="0" max="1000" step="1" value="0" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="icon-btn" data-close="scalperModal">Cancel</button>
        <button id="saveScalperBtn" class="btn-close-blue">Save &amp; Close</button>
      </div>
    </div>
  </div>

  <!-- ================= MARKET PRICES POPUP ================= -->
  <div id="ohlcModal" class="modal-bg">
    <div class="modal-box sm">
      <div class="modal-header">
        <div id="ohlcTitle" class="modal-title" style="font-size:15px;">Market Prices</div>
        <button class="modal-x" data-close="ohlcModal">×</button>
      </div>
      <div id="ohlcBody" class="modal-content"></div>
      <div class="modal-footer">
        <button class="btn-close-blue" data-close="ohlcModal">CLOSE</button>
      </div>
    </div>
  </div>

  <!-- ================= REVERSAL / DIVERSION POPUP ================= -->
  <div id="strikeModal" class="modal-bg">
    <div class="modal-box sm">
      <div class="modal-header">
        <div id="strikeModalTitle" class="modal-title" style="font-size:14.5px;">Reversal/Diversion :-</div>
        <button class="modal-x" data-close="strikeModal">×</button>
      </div>
      <div id="strikeModalBody" class="modal-content"></div>
      <div class="modal-footer">
        <button class="btn-close-blue" data-close="strikeModal">CLOSE</button>
      </div>
    </div>
  </div>

  <script>
    const COA_COLS = [
      { id: 1, eos: "CE", sup: "Strong", res: "Strong", eor: "PE" },
      { id: 2, eos: "NO", sup: "Strong", res: "WTB", eor: "PE" },
      { id: 3, eos: "CE", sup: "Strong", res: "WTT", eor: "NO" },
      { id: 4, eos: "NO", sup: "WTB", res: "Strong", eor: "PE" },
      { id: 5, eos: "CE", sup: "WTT", res: "Strong", eor: "NO" },
      { id: 6, eos: "NO", sup: "WTB", res: "WTB", eor: "PE" },
      { id: 7, eos: "CE", sup: "WTT", res: "WTT", eor: "NO" },
      { id: 8, eos: "NO", sup: "WTB", res: "WTT", eor: "NO" },
      { id: 9, eos: "NO", sup: "WTT", res: "WTB", eor: "NO" }
    ];

    const state = {
      symbol: "NIFTY",
      expiry: "",
      spotMode: true,
      livePolling: true,
      timer: null,
      candleTimer: null,
      inFlight: false,
      lastData: null,
      scalperMode: localStorage.getItem("ltp_scalper_mode") !== "false",
      scalperThreshold: Number(localStorage.getItem("ltp_scalper_threshold") || 0),
      // Chart state
      chartMode: "LIVE", // LIVE | AI_LTP
      magicalCount: 6,   // 4 | 6
      tf: "5",
      days: "1",
      setD: 0,           // 0=OFF, 1=D1, 2=D2, 3=D3
      showChain: true,
      showCandles: true,
      candles: []
    };

    const inFmt = new Intl.NumberFormat("en-IN");
    const fmtInt = (n) => inFmt.format(Math.round(Number(n) || 0));
    const fmtSignedInt = (n) => {
      const v = Math.round(Number(n) || 0);
      return (v > 0 ? "+" : "") + inFmt.format(v);
    };
    const fmt2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n ?? "--"));

    function formatExpiryLabel(isoDate) {
      if (!isoDate || !isoDate.includes("-")) return isoDate || "--";
      const [y, m, d] = isoDate.split("-");
      return `${d}-${m}-${y}`;
    }

    function ordinal(n) {
      const s = ["TH", "ST", "ND", "RD"];
      const v = n % 100;
      return n + (s[(v - 20) % 10] || s[v] || s[0]);
    }

    function buildBannerTitle(symbol, scenario) {
      const id = scenario?.id;
      const txt = scenario?.bannerText || scenario?.name || "";
      if (id === 6) return `${symbol} IS IN BLOOD BATH`;
      if (id === 7) return `${symbol} IS IN BULL RUN`;
      if (id === 8) return `${symbol} IS BOTH SIDE RISKY COA 1.0 8th Scenario`;
      if (id === 9) return `${symbol} IS BOTH SIDE RISKY COA 1.0 9th Scenario`;
      return `${symbol} IS ${txt}`;
    }

    function buildSideMainPill(sideLabel, sideObj) {
      if (!sideObj) return `${sideLabel} --`;
      if (sideObj.status === "STRONG") return `${sideLabel} ${sideObj.strike} - STRONG`;
      return `${sideLabel} ${sideObj.strike} - ${sideObj.status}-${sideObj.targetStrike}`;
    }

    function buildSideSubPill(sideObj) {
      if (!sideObj) return { text: "STABLE STRONG", cls: "sub-neut" };
      let text = sideObj.pressureTag || "STABLE STRONG";
      if (sideObj.status === "WTT") text = "WEAK TOWARDS TOP";
      else if (sideObj.status === "WTB") text = "WEAK TOWARDS BOTTOM";
      const dir = sideObj.pressureDirection;
      const cls = dir === "BULLISH" ? "sub-bull" : dir === "BEARISH" ? "sub-bear" : "sub-neut";
      return { text, cls };
    }

    function renderVel(vel) {
      const v = Number(vel) || 0;
      if (v > 0) return `<div class="v-vel up">+${v.toFixed(2)}%</div>`;
      if (v < 0) return `<div class="v-vel dn">${v.toFixed(2)}%</div>`;
      return `<div class="v-vel zero">0.00%</div>`;
    }

    function renderAcc(acc) {
      if (!state.scalperMode || !acc) return "";
      if (Number(acc.pctGrowth || 0) < state.scalperThreshold) return "";
      const cls = acc.rank === 1 ? "acc-first" : "acc-second";
      return `<span class="acc-tag ${cls}">+${Number(acc.pctGrowth).toFixed(2)}% ${acc.label}</span>`;
    }

    function renderMetricCell(val, pct, vel, acc, color, isItm) {
      const cls = [
        isItm ? "itm" : "",
        color === "blue" ? "c-cyan" : color === "yellow" ? "c-yellow" : ""
      ].filter(Boolean).join(" ");

      return `
        <td class="${cls}">
          <div class="v-num">${fmtInt(val)}</div>
          <div class="v-pct">${Number(pct || 0).toFixed(2)}%</div>
          ${renderVel(vel)}
          ${renderAcc(acc)}
        </td>
      `;
    }

    function renderOiChgCell(val, oi, color, isItm) {
      const pct = oi > 0 ? ((val / oi) * 100).toFixed(1) : "0.0";
      const cls = [
        isItm ? "itm" : "",
        color === "green" ? "c-green" : color === "red" ? "c-red" : ""
      ].filter(Boolean).join(" ");

      return `
        <td class="${cls}">
          <div class="v-num">${fmtSignedInt(val)}</div>
          <div class="v-pct">${Number(val) > 0 ? "+" : ""}${pct}%</div>
        </td>
      `;
    }

    function renderRevCell(row, side) {
      const isItm = side === "call" ? row.isAboveImaginary : !row.isAboveImaginary;
      const cls = `td-rev ${isItm ? "itm" : ""}`;
      if (state.spotMode) {
        const lbl = side === "call" ? row.reversals.sReversalLabel : row.reversals.rReversalLabel;
        const isBreak = lbl === "Break Out" || lbl === "Break Down";
        return `<td class="${cls}" data-strike="${row.strike}">${isBreak ? `<span class="brk-txt">${lbl}</span>` : lbl}</td>`;
      } else {
        const o = row[side];
        const chCls = o.chg >= 0 ? "pos" : "neg";
        return `
          <td class="${cls}" data-strike="${row.strike}">
            <div class="ltp-px">${o.ltp.toFixed(2)}</div>
            <div class="ltp-ch ${chCls}">${o.chg >= 0 ? "+" : ""}${o.chg.toFixed(2)}</div>
          </td>
        `;
      }
    }

    function imagBadgeHtml(item) {
      if (!item) return "";
      const st = item.status || "STRONG";
      const cls = st === "WTT" ? "ip-wtt" : st === "WTB" ? "ip-wtb" : "";
      const arrow = st === "WTT" ? "▲" : st === "WTB" ? "▼" : "";
      return `<span class="imag-pill ${cls}">${st} ${Number(item.pct || 0).toFixed(2)}% ${arrow}</span>`;
    }

    function renderImaginaryLineRow(data) {
      const b = data.imaginaryLine?.badges || {};
      return `
        <tr class="imag-row">
          <td colspan="5"></td>
          <td>${imagBadgeHtml(b.callOi)}</td>
          <td>${imagBadgeHtml(b.callVol)}</td>
          <td></td>
          <td>
            <button id="imagSpotBtn" class="imag-spot-btn" title="Click for Open / High / Low / Close">
              ${Number(data.meta.spotPrice || 0).toFixed(2)}
            </button>
          </td>
          <td></td>
          <td>${imagBadgeHtml(b.putVol)}</td>
          <td>${imagBadgeHtml(b.putOi)}</td>
          <td colspan="4"></td>
        </tr>
      `;
    }

    function renderCoaGrid(activeId) {
      const renderStateCell = (val, isActive) => {
        const act = isActive ? "coa-active-cell" : "";
        if (val === "Strong") return `<td class="coa-strong ${act}">Strong</td>`;
        if (val === "WTT") return `<td class="coa-arrow ${act}" title="Weak Towards Top">⬆</td>`;
        return `<td class="coa-arrow ${act}" title="Weak Towards Bottom">⬇</td>`;
      };
      const renderTradeCell = (val, isActive) => {
        const act = isActive ? "coa-active-cell" : "";
        if (val === "CE" || val === "PE") return `<td class="coa-green ${act}">${val}</td>`;
        return `<td class="coa-red ${act}"></td>`;
      };

      document.getElementById("coaGridTable").innerHTML = `
        <thead>
          <tr>
            <th></th>
            ${COA_COLS.map((c) => `<th class="${c.id === activeId ? "coa-col-active" : ""}">${c.id}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="coa-row-lbl">Trading @ EOS</td>
            ${COA_COLS.map((c) => renderTradeCell(c.eos, c.id === activeId)).join("")}
          </tr>
          <tr>
            <td class="coa-row-lbl">Support</td>
            ${COA_COLS.map((c) => renderStateCell(c.sup, c.id === activeId)).join("")}
          </tr>
          <tr>
            <td class="coa-row-lbl">Resistance</td>
            ${COA_COLS.map((c) => renderStateCell(c.res, c.id === activeId)).join("")}
          </tr>
          <tr>
            <td class="coa-row-lbl">Trading @ EOR</td>
            ${COA_COLS.map((c) => renderTradeCell(c.eor, c.id === activeId)).join("")}
          </tr>
        </tbody>
      `;
    }

    /* ================= STEP 6: LIGHTWEIGHT CHARTS ENGINE ================= */
    let ltpChart = null;
    let candleSeries = null;
    let activePriceLines = [];

    function initChart() {
      const container = document.getElementById("ltpChartDiv");
      if (!container || ltpChart || typeof LightweightCharts === "undefined") return;

      ltpChart = LightweightCharts.createChart(container, {
        width: container.clientWidth || 420,
        height: container.clientHeight || 460,
        layout: {
          background: { color: "#ffffff" },
          textColor: "#111827",
          fontSize: 11
        },
        grid: {
          vertLines: { color: "#f1f5f9" },
          horzLines: { color: "#f1f5f9" }
        },
        crosshair: {
          mode: LightweightCharts.CrosshairMode.Normal
        },
        rightPriceScale: {
          borderColor: "#cbd5e1"
        },
        timeScale: {
          borderColor: "#cbd5e1",
          timeVisible: true,
          secondsVisible: false
        }
      });

      candleSeries = ltpChart.addCandlestickSeries({
        upColor: "#16a34a",
        downColor: "#dc2626",
        borderVisible: false,
        wickUpColor: "#16a34a",
        wickDownColor: "#dc2626"
      });

      const ro = new ResizeObserver(() => {
        if (!ltpChart) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w > 20 && h > 20) ltpChart.applyOptions({ width: w, height: h });
      });
      ro.observe(container);
    }

    function clearPriceLines() {
      if (!candleSeries) return;
      for (const pl of activePriceLines) {
        try { candleSeries.removePriceLine(pl); } catch (_) {}
      }
      activePriceLines = [];
    }

    function addLine(price, title, color, lineWidth = 2, lineStyle = 0) {
      const num = Number(price);
      if (!candleSeries || !Number.isFinite(num) || num <= 0) return null;
      const pl = candleSeries.createPriceLine({
        price: num,
        color,
        lineWidth,
        lineStyle,
        axisLabelVisible: true,
        title
      });
      activePriceLines.push(pl);
      return { price: num, title, color };
    }

    function renderChartLines() {
      if (!candleSeries || !state.lastData) return;
      clearPriceLines();

      const { magicalLines, riskStrip, scenario, diversions, meta } = state.lastData;
      const LS = LightweightCharts.LineStyle;
      const legendItems = [];
      const ov = document.getElementById("aiOverlay");

      const pushLine = (price, title, color, w, st) => {
        const res = addLine(price, title, color, w, st);
        if (res) legendItems.push(res);
      };

      if (state.chartMode === "LIVE") {
        ov.style.display = "none";
        pushLine(magicalLines.eor, "EOR", "#dc2626", 2, LS.Solid);
        pushLine(magicalLines.eorPlus1, "EOR+1", "#ef4444", 1, LS.Dashed);
        if (state.magicalCount === 6) {
          pushLine(magicalLines.eorPlus2, "EOR+2", "#991b1b", 1, LS.Dotted);
        }
        pushLine(magicalLines.eos, "EOS", "#16a34a", 2, LS.Solid);
        pushLine(magicalLines.eosMinus1, "EOS-1", "#22c55e", 1, LS.Dashed);
        if (state.magicalCount === 6) {
          pushLine(magicalLines.eosMinus2, "EOS-2", "#166534", 1, LS.Dotted);
        }
      } else {
        // AI LTP MODE: Strictly filters out counter-trend lines per COA 1.0 Scenario
        const id = scenario?.id || 1;
        const isBearish = id === 2 || id === 4 || id === 6;
        const isBullish = id === 3 || id === 5 || id === 7;
        const isRisky = id === 8 || id === 9;

        if (isBearish) {
          ov.className = "ai-banner-overlay ai-ov-red";
          ov.textContent = `AI LTP: ${scenario.name} — PE ONLY (Support Lines Hidden)`;
          ov.style.display = "block";
          pushLine(riskStrip.resistance.risky, "R Risky (PE)", "#dc2626", 2, LS.Solid);
          pushLine(riskStrip.resistance.moderate, "R Moderate", "#ef4444", 2, LS.Dashed);
          pushLine(riskStrip.resistance.maxPain, "R Max Pain (SL)", "#7f1d1d", 2, LS.Dotted);
        } else if (isBullish) {
          ov.className = "ai-banner-overlay ai-ov-green";
          ov.textContent = `AI LTP: ${scenario.name} — CE ONLY (Resistance Lines Hidden)`;
          ov.style.display = "block";
          pushLine(riskStrip.support.risky, "S Risky (CE)", "#16a34a", 2, LS.Solid);
          pushLine(riskStrip.support.moderate, "S Moderate", "#22c55e", 2, LS.Dashed);
          pushLine(riskStrip.support.maxPain, "S Max Pain (SL)", "#14532d", 2, LS.Dotted);
        } else if (isRisky) {
          ov.className = "ai-banner-overlay ai-ov-yellow";
          ov.textContent = `AI LTP: COA 1.0 #${id} BOTH SIDE RISKY — WAIT / NO TRADE`;
          ov.style.display = "block";
          pushLine(magicalLines.eor, "EOR (Watch)", "#9ca3af", 1, LS.Dotted);
          pushLine(magicalLines.eos, "EOS (Watch)", "#9ca3af", 1, LS.Dotted);
        } else {
          ov.className = "ai-banner-overlay ai-ov-green";
          ov.textContent = `AI LTP: CONSOLIDATION — CE @ EOS & PE @ EOR`;
          ov.style.display = "block";
          pushLine(riskStrip.resistance.risky, "R Risky (PE)", "#dc2626", 2, LS.Solid);
          pushLine(riskStrip.resistance.moderate, "R Moderate", "#ef4444", 1, LS.Dashed);
          pushLine(riskStrip.support.risky, "S Risky (CE)", "#16a34a", 2, LS.Solid);
          pushLine(riskStrip.support.moderate, "S Moderate", "#22c55e", 1, LS.Dashed);
        }
      }

      // SET D (D1, D2, D3 Diversion-to-Diversion Scalping Lines around live Spot)
      if (state.setD > 0 && Array.isArray(diversions) && diversions.length) {
        const spot = Number(meta.spotPrice) || 0;
        const above = diversions
          .filter((d) => d.rDiversion > spot)
          .sort((a, b) => a.rDiversion - b.rDiversion)
          .slice(0, state.setD);
        const below = diversions
          .filter((d) => d.sDiversion <= spot)
          .sort((a, b) => b.sDiversion - a.sDiversion)
          .slice(0, state.setD);

        above.forEach((d, idx) => {
          pushLine(d.rDiversion, `D${idx + 1} Up (${d.strike})`, "#9333ea", 1, LS.LargeDashed);
        });
        below.forEach((d, idx) => {
          pushLine(d.sDiversion, `D${idx + 1} Dn (${d.strike})`, "#ea580c", 1, LS.LargeDashed);
        });
      }

      // Render compact legend strip under chart
      document.getElementById("chartLegend").innerHTML = legendItems
        .map(
          (item) =>
            `<span class="leg-item"><span class="leg-dot" style="background:${item.color};"></span>${item.title}: <strong>${item.price.toFixed(2)}</strong></span>`
        )
        .join("");
    }

    async function fetchCandles() {
      initChart();
      const tag = document.getElementById("chartSessionTag");
      try {
        const params = new URLSearchParams({
          symbol: state.symbol,
          interval: state.tf,
          days: state.days
        });
        const res = await fetch(`/api/candles?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json?.error || `HTTP ${res.status}`);

        state.candles = Array.isArray(json.candles) ? json.candles : [];
        if (candleSeries && state.candles.length) {
          candleSeries.setData(state.candles);
          ltpChart.timeScale().fitContent();
          renderChartLines();
        }
        const lastSess = json.sessionDates?.[json.sessionDates.length - 1] || "";
        tag.textContent = lastSess
          ? `${formatExpiryLabel(lastSess)} • ${state.candles.length} bars`
          : `${state.candles.length} bars`;
      } catch (err) {
        tag.textContent = `Chart err`;
      }
    }

    function updatePanelVisibility() {
      const chainEl = document.getElementById("chainContainer");
      const chartEl = document.getElementById("chartPanel");
      const chainBtn = document.getElementById("chainBtn");
      const candleBtn = document.getElementById("candleBtn");

      chainEl.classList.toggle("hidden", !state.showChain);
      chartEl.classList.toggle("open", state.showCandles);
      chartEl.classList.toggle("full-width", !state.showChain && state.showCandles);
      chainBtn.classList.toggle("tab-active", state.showChain);
      candleBtn.classList.toggle("tab-active", state.showCandles);

      if (state.showCandles) {
        setTimeout(() => {
          initChart();
          const container = document.getElementById("ltpChartDiv");
          if (ltpChart && container.clientWidth > 20) {
            ltpChart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
            ltpChart.timeScale().fitContent();
          }
          if (!state.candles.length) fetchCandles();
          else renderChartLines();
        }, 40);
      }
    }

    function renderAll(data) {
      state.lastData = data;
      const { meta, scenario, support, resistance, riskStrip, totals, strikes } = data;

      const expSel = document.getElementById("expirySelect");
      if (Array.isArray(meta.expiries) && meta.expiries.length) {
        const currentVals = [...expSel.options].map((o) => o.value).join(",");
        const nextVals = meta.expiries.join(",");
        if (currentVals !== nextVals) {
          expSel.innerHTML = meta.expiries
            .map((e) => `<option value="${e}">${formatExpiryLabel(e)}</option>`)
            .join("");
        }
        expSel.value = meta.expiry;
        state.expiry = meta.expiry;
      }

      const bannerTitle = buildBannerTitle(meta.symbol, scenario);
      const bannerEl = document.getElementById("scenarioBanner");
      const colorMap = { red: "b-red", green: "b-green", yellow: "b-yellow", blue: "b-blue" };
      bannerEl.className = `scenario-banner ${colorMap[scenario.bannerColor] || "b-blue"}`;
      bannerEl.textContent = bannerTitle;

      const timeStr = meta.istTime || new Date(meta.timestamp).toLocaleTimeString("en-IN");
      document.getElementById("istClock").textContent = `${meta.istDate ? formatExpiryLabel(meta.istDate) + " " : ""}${timeStr}`;
      document.getElementById("coaClock").textContent = `Today ${timeStr}`;

      const expDate = new Date(`${meta.expiry}T15:30:00+05:30`);
      const diffMs = Math.max(0, expDate - new Date());
      const d = Math.floor(diffMs / 86400000);
      const h = Math.floor((diffMs % 86400000) / 3600000);
      const m = Math.floor((diffMs % 3600000) / 60000);
      document.getElementById("expiryCountdown").textContent = `${d}d ${h}h ${m}m`;

      const ohlc = meta.spotOhlc || {};
      const subSpot = document.getElementById("subSpot");
      subSpot.className = (ohlc.chg || 0) >= 0 ? "st-green" : "st-red";
      subSpot.textContent = `${Number(meta.spotPrice).toFixed(2)} (${(ohlc.chg || 0) >= 0 ? "+" : ""}${Number(ohlc.chgPct || 0).toFixed(2)}%)`;

      document.getElementById("scalperBadge").textContent = state.scalperMode
        ? `ON ≥${state.scalperThreshold}%`
        : "OFF";

      document.getElementById("lotBadge").textContent = `LOT : ${meta.lotSize}`;
      document.getElementById("resRisky").textContent = fmt2(riskStrip.resistance.risky);
      document.getElementById("resModerate").textContent = fmt2(riskStrip.resistance.moderate);
      document.getElementById("resMaxPain").textContent = fmt2(riskStrip.resistance.maxPain);
      document.getElementById("resMaxGain").textContent = fmt2(riskStrip.resistance.maxGain);

      document.getElementById("supRisky").textContent = fmt2(riskStrip.support.risky);
      document.getElementById("supModerate").textContent = fmt2(riskStrip.support.moderate);
      document.getElementById("supMaxPain").textContent = fmt2(riskStrip.support.maxPain);
      document.getElementById("supMaxGain").textContent = fmt2(riskStrip.support.maxGain);

      document.getElementById("resMainPill").textContent = buildSideMainPill("RESISTANCE", resistance);
      const rSub = buildSideSubPill(resistance);
      const resSubEl = document.getElementById("resSubPill");
      resSubEl.textContent = rSub.text;
      resSubEl.className = `sr-sub-pill ${rSub.cls}`;

      document.getElementById("supMainPill").textContent = buildSideMainPill("SUPPORT", support);
      const sSub = buildSideSubPill(support);
      const supSubEl = document.getElementById("supSubPill");
      supSubEl.textContent = sSub.text;
      supSubEl.className = `sr-sub-pill ${sSub.cls}`;

      document.getElementById("atmValue").textContent = meta.atmStrike;
      document.getElementById("thCallRev").textContent = state.spotMode ? "S-REVERSAL" : "LTP";
      document.getElementById("thPutRev").textContent = state.spotMode ? "R-REVERSAL" : "LTP";

      let rowsHtml = "";
      let imagInserted = false;

      for (const row of strikes) {
        if (!imagInserted && row.strike > meta.spotPrice) {
          rowsHtml += renderImaginaryLineRow(data);
          imagInserted = true;
        }
        const cItm = row.isAboveImaginary;
        const pItm = !row.isAboveImaginary;
        const cCls = cItm ? "itm" : "";
        const pCls = pItm ? "itm" : "";

        rowsHtml += `
          <tr>
            <td class="${cCls}">${row.pcrOi.toFixed(2)}</td>
            <td class="${cCls}">${row.pcrVol.toFixed(2)}</td>
            <td class="${cCls}">${row.call.tv.toFixed(1)}</td>
            <td class="${cCls}">${row.call.iv.toFixed(1)}</td>
            ${renderOiChgCell(row.call.oiChg, row.call.oi, row.call.oiChgColor, cItm)}
            ${renderMetricCell(row.call.oi, row.call.oiPct, row.call.oiVel, row.call.oiAccretion, row.call.oiColor, cItm)}
            ${renderMetricCell(row.call.volume, row.call.volPct, row.call.volVel, row.call.volAccretion, row.call.volColor, cItm)}
            ${renderRevCell(row, "call")}
            <td class="td-strike" data-strike="${row.strike}">${Number(row.strike).toFixed(1)}</td>
            ${renderRevCell(row, "put")}
            ${renderMetricCell(row.put.volume, row.put.volPct, row.put.volVel, row.put.volAccretion, row.put.volColor, pItm)}
            ${renderMetricCell(row.put.oi, row.put.oiPct, row.put.oiVel, row.put.oiAccretion, row.put.oiColor, pItm)}
            ${renderOiChgCell(row.put.oiChg, row.put.oi, row.put.oiChgColor, pItm)}
            <td class="${pCls}">${row.put.iv.toFixed(1)}</td>
            <td class="${pCls}">${row.put.tv.toFixed(1)}</td>
            <td class="${pCls}" style="font-weight:700;">${row.put.ltp.toFixed(2)}</td>
          </tr>
        `;
      }

      if (!imagInserted) rowsHtml += renderImaginaryLineRow(data);

      const diffOiCls = totals.diffOi >= 0 ? "pos" : "neg";
      rowsHtml += `
        <tr class="totals-row">
          <td colspan="4">PCR OI: ${Number(totals.pcrOi || 0).toFixed(2)}</td>
          <td>${fmtSignedInt(totals.callOiChg)}</td>
          <td>${fmtInt(totals.callOi)}</td>
          <td>${fmtInt(totals.callVol)}</td>
          <td>--</td>
          <td class="tot-center">PE-CE<br>${fmtSignedInt(totals.diffOi)}</td>
          <td>--</td>
          <td>${fmtInt(totals.putVol)}</td>
          <td>${fmtInt(totals.putOi)}</td>
          <td>${fmtSignedInt(totals.putOiChg)}</td>
          <td colspan="3" class="${diffOiCls}">PCR V: ${Number(totals.pcrVol || 0).toFixed(2)}</td>
        </tr>
      `;

      const tbody = document.getElementById("chainBody");
      tbody.innerHTML = rowsHtml;

      const imagSpotBtn = document.getElementById("imagSpotBtn");
      if (imagSpotBtn) imagSpotBtn.addEventListener("click", () => openOhlcModal(data));

      tbody.querySelectorAll("[data-strike]").forEach((el) => {
        el.addEventListener("click", () => {
          const k = Number(el.getAttribute("data-strike"));
          const found = strikes.find((r) => r.strike === k);
          if (found) openStrikeModal(found, meta.spotPrice);
        });
      });

      // Update Magical Lines & AI LTP lines on chart
      renderChartLines();

      // Update COA Modal
      document.getElementById("coaModalTitle").textContent = `LTP Calculator - ${bannerTitle}`;
      document.getElementById("tabBtnScenario").textContent = `${ordinal(scenario.id || 1)} SCENARIO`;
      renderCoaGrid(scenario.id);

      const renderLogs = (logs) => {
        if (!Array.isArray(logs) || !logs.length) {
          return `<tr><td colspan="6" style="text-align:center;color:#6b7280;padding:16px;">No shifts logged yet for this session.</td></tr>`;
        }
        return logs.map((l) => `
          <tr>
            <td><strong>${l.time}</strong></td>
            <td>${Number(l.spotPrice || 0).toFixed(2)}</td>
            <td>${l.spotReversal}</td>
            <td>${l.strikeStatus}</td>
            <td>${l.description}</td>
            <td class="${l.direction === "BULLISH" ? "pos" : l.direction === "BEARISH" ? "neg" : ""}"><strong>${l.direction}</strong></td>
          </tr>
        `).join("");
      };
      document.getElementById("resLogBody").innerHTML = renderLogs(data.shiftLogs?.resistance);
      document.getElementById("supLogBody").innerHTML = renderLogs(data.shiftLogs?.support);

      const st = data.storage;
      const rf = document.getElementById("redisFooter");
      if (st?.enabled && st?.saved) {
        rf.innerHTML = `Redis Sync: <strong style="color:#4ade80;">SAVED (${st.istTime || "OK"})</strong>`;
      } else if (st?.enabled) {
        rf.innerHTML = `Redis Sync: <strong style="color:#f87171;">WRITE ERROR</strong>`;
      } else {
        rf.textContent = "Redis Sync: Local Mode";
      }
    }

    function openOhlcModal(data) {
      const o = data.meta.spotOhlc || {};
      document.getElementById("ohlcTitle").textContent = "Market Prices";
      document.getElementById("ohlcBody").innerHTML = `
        <div class="mp-list">
          <div class="mp-row"><span class="mp-k">Spot LTP</span><span>${Number(o.ltp || data.meta.spotPrice).toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">Open</span><span>${Number(o.open || 0).toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">High</span><span class="pos">${Number(o.high || 0).toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">Low</span><span class="neg">${Number(o.low || 0).toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">Prev Close</span><span>${Number(o.close || 0).toFixed(2)}</span></div>
        </div>
      `;
      document.getElementById("ohlcModal").classList.add("open");
    }

    function openStrikeModal(row, spotPrice) {
      document.getElementById("strikeModalTitle").textContent = `Reversal/Diversion :- Strike ${row.strike}`;
      document.getElementById("strikeModalBody").innerHTML = `
        <div class="mp-list">
          <div class="mp-row"><span class="mp-k">Spot</span><span>${Number(spotPrice || 0).toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">S-Reversal (EOS Diversion)</span><span class="pos">${row.reversals.sReversalVal.toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">R-Reversal (EOR Diversion)</span><span class="neg">${row.reversals.rReversalVal.toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">CE LTP / Time Value</span><span>${row.call.ltp.toFixed(2)} / ${row.call.tv.toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">PE LTP / Time Value</span><span>${row.put.ltp.toFixed(2)} / ${row.put.tv.toFixed(2)}</span></div>
          <div class="mp-row"><span class="mp-k">IV (CE / PE)</span><span>${row.call.iv.toFixed(2)}% / ${row.put.iv.toFixed(2)}%</span></div>
        </div>
      `;
      document.getElementById("strikeModal").classList.add("open");
    }

    async function fetchLtp() {
      if (state.inFlight) return;
      state.inFlight = true;
      const errEl = document.getElementById("errorBanner");

      try {
        const params = new URLSearchParams({ symbol: state.symbol });
        if (state.expiry) params.set("expiry", state.expiry);
        const res = await fetch(`/api/ltp?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json?.error || `HTTP ${res.status}`);
        errEl.style.display = "none";
        renderAll(json);
      } catch (err) {
        errEl.textContent = `Feed Error: ${err.message}`;
        errEl.style.display = "block";
      } finally {
        state.inFlight = false;
      }
    }

    function startPolling() {
      if (state.timer) clearInterval(state.timer);
      if (state.candleTimer) clearInterval(state.candleTimer);
      if (state.livePolling) {
        state.timer = setInterval(fetchLtp, 5000);
        state.candleTimer = setInterval(fetchCandles, 15000);
      }
    }

    // EVENTS
    document.getElementById("symbolSelect").addEventListener("change", (e) => {
      state.symbol = e.target.value;
      state.expiry = "";
      fetchLtp();
      fetchCandles();
    });

    document.getElementById("expirySelect").addEventListener("change", (e) => {
      state.expiry = e.target.value;
      fetchLtp();
    });

    document.getElementById("spotToggleBtn").addEventListener("click", (e) => {
      state.spotMode = !state.spotMode;
      e.target.classList.toggle("spot-off", !state.spotMode);
      if (state.lastData) renderAll(state.lastData);
    });

    document.getElementById("liveToggleBtn").addEventListener("click", (e) => {
      state.livePolling = !state.livePolling;
      e.target.textContent = state.livePolling ? "Live" : "Paused";
      e.target.classList.toggle("live-active", state.livePolling);
      startPolling();
    });

    document.getElementById("refreshBtn").addEventListener("click", () => {
      fetchLtp();
      fetchCandles();
    });

    document.getElementById("chainBtn").addEventListener("click", () => {
      if (state.showChain && !state.showCandles) return;
      state.showChain = !state.showChain;
      updatePanelVisibility();
    });

    document.getElementById("candleBtn").addEventListener("click", () => {
      if (state.showCandles && !state.showChain) return;
      state.showCandles = !state.showCandles;
      updatePanelVisibility();
    });

    // Chart Controls
    document.getElementById("lineCountBtn").addEventListener("click", (e) => {
      state.magicalCount = state.magicalCount === 6 ? 4 : 6;
      e.target.textContent = `${state.magicalCount} Lines`;
      renderChartLines();
    });

    document.getElementById("chartLiveBtn").addEventListener("click", () => {
      state.chartMode = "LIVE";
      document.getElementById("chartLiveBtn").classList.add("active-live");
      document.getElementById("chartAiBtn").classList.remove("active-ai");
      renderChartLines();
    });

    document.getElementById("chartAiBtn").addEventListener("click", () => {
      state.chartMode = "AI_LTP";
      document.getElementById("chartAiBtn").classList.add("active-ai");
      document.getElementById("chartLiveBtn").classList.remove("active-live");
      renderChartLines();
    });

    document.getElementById("tfSelect").addEventListener("change", (e) => {
      state.tf = e.target.value;
      fetchCandles();
    });

    document.getElementById("daysSelect").addEventListener("change", (e) => {
      state.days = e.target.value;
      fetchCandles();
    });

    document.getElementById("setDSelect").addEventListener("change", (e) => {
      state.setD = Number(e.target.value) || 0;
      renderChartLines();
    });

    // Modals
    document.getElementById("scenarioBanner").addEventListener("click", () => {
      document.getElementById("coaModal").classList.add("open");
    });

    document.getElementById("scalperBtn").addEventListener("click", () => {
      document.getElementById("scalperModeInput").checked = state.scalperMode;
      document.getElementById("scalperThresholdInput").value = state.scalperThreshold;
      document.getElementById("scalperModal").classList.add("open");
    });

    document.getElementById("saveScalperBtn").addEventListener("click", () => {
      state.scalperMode = document.getElementById("scalperModeInput").checked;
      state.scalperThreshold = Math.max(0, Number(document.getElementById("scalperThresholdInput").value) || 0);
      localStorage.setItem("ltp_scalper_mode", String(state.scalperMode));
      localStorage.setItem("ltp_scalper_threshold", String(state.scalperThreshold));
      document.getElementById("scalperModal").classList.remove("open");
      if (state.lastData) renderAll(state.lastData);
    });

    document.querySelectorAll(".mtab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".mtab").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".mpane").forEach((p) => (p.style.display = "none"));
        btn.classList.add("active");
        document.getElementById(btn.getAttribute("data-tab")).style.display = "block";
      });
    });

    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.getAttribute("data-close")).classList.remove("open");
      });
    });

    document.querySelectorAll(".modal-bg").forEach((bg) => {
      bg.addEventListener("click", (e) => {
        if (e.target === bg) bg.classList.remove("open");
      });
    });

    // Boot
    updatePanelVisibility();
    fetchLtp();
    fetchCandles();
    startPolling();
  </script>
</body>
</html>
