// 16px en los controles: con menos, iOS hace zoom al enfocarlos.
export const FORM_STYLES = `
:host { display: block; }
* { box-sizing: border-box; margin: 0; padding: 0; }
[hidden] { display: none !important; }
.form { color: #111827; background: #fff; font: 16px/1.5 var(--font, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); text-align: left; max-width: 560px; padding: 16px; border-radius: 8px; }
.field { margin-bottom: 14px; }
label { display: block; font-weight: 600; margin-bottom: 4px; }
input, select, textarea { width: 100%; min-height: 44px; padding: 8px 10px; font: inherit; color: #111827; background: #fff; border: 1px solid #6b7280; border-radius: 6px; }
textarea { min-height: 120px; resize: vertical; }
[aria-invalid="true"] { border: 2px solid #b91c1c; }
.error, .alert { color: #b91c1c; font-size: 14px; }
.alert { margin-bottom: 12px; font-size: 16px; }
.alert:empty, .error:empty { display: none; }
button { min-height: 44px; padding: 8px 20px; font: inherit; font-weight: 600; color: var(--on-primary); background: var(--primary); border: 2px solid var(--edge); border-radius: 6px; cursor: pointer; }
button[aria-disabled="true"] { opacity: .7; cursor: progress; }
.policy { margin-bottom: 14px; }
.policy a { color: inherit; }
.code { display: block; margin: 8px 0; font: 700 22px/1.4 ui-monospace, Menlo, Consolas, monospace; user-select: all; }
.trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
:focus-visible { outline: 3px solid #111827; outline-offset: 2px; }
`;
