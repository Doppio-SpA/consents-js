import { PROSE_STYLES } from '../policy/markdown';

// Medidas en px: `rem` dependería del tamaño de letra del sitio.
export const STYLES = `
:host { all: initial; }
:host([data-doppio-embed]) .box { min-height: inherit; }
* { box-sizing: border-box; margin: 0; padding: 0; }
[hidden] { display: none !important; }
.box { color: #111827; background: #fff; font: 15px/1.5 var(--font, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); text-align: left; border: 1px solid #d1d5db; border-radius: 10px; box-shadow: 0 10px 30px rgba(0, 0, 0, .2); padding: 20px; overflow: auto; max-height: calc(100vh - 24px); }
.banner { position: fixed; z-index: 2147483647; }
.bottom { left: 12px; right: 12px; bottom: 12px; }
.bottom_left { left: 12px; bottom: 12px; width: min(380px, calc(100vw - 24px)); }
.center { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 24px)); }
dialog { margin: auto; width: min(560px, calc(100vw - 24px)); }
dialog::backdrop { background: rgba(17, 24, 39, .6); }
h2 { font-size: 18px; line-height: 1.3; margin-bottom: 6px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.choice { flex: 1 1 140px; min-height: 44px; padding: 8px 14px; font-family: inherit; font-size: 15px; font-weight: 600; line-height: 1.3; color: var(--on-primary); background: var(--primary); border: 2px solid var(--edge); border-radius: 6px; cursor: pointer; }
.link { display: inline-block; min-height: 24px; font: inherit; color: #111827; background: none; border: 0; text-decoration: underline; cursor: pointer; }
.center-row { margin-top: 10px; text-align: center; }
.category { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid #e5e7eb; }
.category:first-of-type { margin-top: 12px; }
input { flex: none; width: 20px; height: 20px; margin-top: 2px; accent-color: var(--edge); cursor: pointer; }
input:disabled { cursor: default; }
label { display: block; font-weight: 600; cursor: pointer; }
.tag { font-weight: 400; font-style: italic; }
.policy { margin-top: 8px; }
.embed { height: 100%; min-height: inherit; max-height: none; box-shadow: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; }
.embed .choice { flex: none; }
.reopen { position: fixed; z-index: 2147483647; bottom: 16px; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; color: var(--on-primary); background: var(--primary); border: 2px solid var(--edge); border-radius: 50%; box-shadow: 0 4px 12px rgba(0, 0, 0, .25); cursor: pointer; }
.bottom_right.reopen { right: 16px; }
.bottom_left.reopen { left: 16px; width: 48px; bottom: 16px; }
:focus-visible { outline: 3px solid #111827; outline-offset: 2px; box-shadow: 0 0 0 6px #fff; }
h2:focus { outline: none; box-shadow: none; }
@media print { .banner, .reopen { display: none; } }
.prose { margin-top: 12px; }
.back { margin-top: 12px; }
${PROSE_STYLES}`;
