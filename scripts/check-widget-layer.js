/* Проверка: висит ли окно виджета на WorkerW/Progman (слой рабочего стола) */
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
const FindWindowW   = user32.func('void* __stdcall FindWindowW(str16 cls, str16 win)');
const FindWindowExW = user32.func('void* __stdcall FindWindowExW(void* parent, void* after, str16 cls, str16 win)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(void* h, str16 buf, int max)');
const addr = (p) => { try { return koffi.address(p); } catch { return 0; } };

function kids(parent, depth) {
  let h = null, out = [];
  for (let i = 0; i < 64; i++) {
    h = FindWindowExW(parent, h, null, null);
    if (!h || addr(h) === 0) break;
    const buf = Buffer.alloc(512);
    GetClassNameW(h, buf, 256);
    const cls = buf.toString('utf16le').split('\0')[0];
    out.push(' '.repeat(depth * 2) + cls + ' @0x' + addr(h).toString(16));
    if (cls === 'WorkerW' || cls === 'Chrome_WidgetWin_0') out = out.concat(kids(h, depth + 1));
  }
  return out;
}

const progman = FindWindowW('Progman', null);
console.log('Progman @0x' + addr(progman).toString(16));
console.log(kids(progman, 1).join('\n'));
console.log('--- top-level WorkerW/SHELLDLL ---');
let h = null;
for (let i = 0; i < 128; i++) {
  h = FindWindowExW(null, h, null, null);
  if (!h || addr(h) === 0) break;
  const buf = Buffer.alloc(512);
  GetClassNameW(h, buf, 256);
  const cls = buf.toString('utf16le').split('\0')[0];
  if (cls === 'WorkerW' || cls === 'Shell_TrayWnd') console.log(cls + ' @0x' + addr(h).toString(16));
}
