// janelas.js: lista as janelas abertas do Windows (posição e tamanho) para a aranha usar como plataformas
// Roda no processo principal. Depende de: koffi (chama user32.dll e dwmapi.dll) e do screen do Electron
const { screen } = require('electron');

// ---------- Ponte com o Windows ----------
let api = null;                                    // fica null fora do Windows: a lista sai vazia
if (process.platform === 'win32') {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const dwm = koffi.load('dwmapi.dll');
    const EnumProc = koffi.proto('bool __stdcall EnumProc(intptr hwnd, intptr lparam)');   // formato do callback
    api = {
        enumerar: user32.func('bool __stdcall EnumWindows(EnumProc *cb, intptr lparam)'),
        visivel: user32.func('bool __stdcall IsWindowVisible(intptr hwnd)'),
        minimizada: user32.func('bool __stdcall IsIconic(intptr hwnd)'),
        maximizada: user32.func('bool __stdcall IsZoomed(intptr hwnd)'),
        estiloEx: user32.func('int32 __stdcall GetWindowLongW(intptr hwnd, int32 index)'),
        classe: user32.func('int32 __stdcall GetClassNameW(intptr hwnd, void *buf, int32 max)'),
        atributo: dwm.func('int32 __stdcall DwmGetWindowAttribute(intptr hwnd, uint32 attr, void *out, uint32 size)')
    };
}

// Classes que NÃO são janelas de verdade: área de trabalho e barra de tarefas
const CLASSES_IGNORADAS = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']);

// Lê o nome da classe da janela (texto UTF-16 do Windows)
function classeDe(h) {
    const buf = Buffer.alloc(512);                 // 256 caracteres × 2 bytes
    const n = api.classe(h, buf, 256);
    return buf.toString('utf16le', 0, n * 2);
}

// ---------- Lista de janelas ----------
// ignorar: ids (HWND) das nossas próprias janelas. Devolve da mais NA FRENTE para a mais ao fundo.
function listarJanelas(ignorar = []) {
    if (!api) return [];

    const handles = [];
    api.enumerar((hwnd) => { handles.push(Number(hwnd)); return true; }, 0);   // callback curto: só anota

    const lista = [];
    for (const h of handles) {
        if (ignorar.includes(h) || !api.visivel(h) || api.minimizada(h)) continue;

        const ex = api.estiloEx(h, -20);                                       // -20 = GWL_EXSTYLE
        if ((ex & 0x80) || (ex & 0x08000000)) continue;                        // janela de ferramenta / que não ativa

        const nuvem = Buffer.alloc(4);
        api.atributo(h, 14, nuvem, 4);                                         // 14 = DWMWA_CLOAKED
        if (nuvem.readUInt32LE(0) !== 0) continue;                             // "escondida" (app suspenso do Windows)

        if (CLASSES_IGNORADAS.has(classeDe(h))) continue;

        const b = Buffer.alloc(16);
        if (api.atributo(h, 9, b, 16) !== 0) continue;                         // 9 = DWMWA_EXTENDED_FRAME_BOUNDS (borda visível)
        const px = { x: b.readInt32LE(0), y: b.readInt32LE(4), width: b.readInt32LE(8) - b.readInt32LE(0), height: b.readInt32LE(12) - b.readInt32LE(4) };
        const r = screen.screenToDipRect(null, px);                            // pixels físicos -> pixels do Electron (DPI)

        if (r.width < 120 || r.height < 40) continue;                          // pequena demais para ser plataforma
        lista.push({ id: h, z: lista.length, x: r.x, y: r.y, w: r.width, h: r.height, max: !!api.maximizada(h) });
    }
    return lista;
}

module.exports = { listarJanelas };