const VEL = 22;                  // velocidade de andar (px/s)
const ANDAR_SOZINHA = true;      // andar pela tela fica DESLIGADO até a etapa de andar
const GRAV = 1800;               // gravidade da janela (px/s²)

// ---------- Barra de tarefas que se esconde ----------
const ALTURA_BARRA = 40;         // Windows 10: 40. Windows 11: 48. Ajuste olhando a sua barra.
const BARRA_ESPERA = 150;        // ms com o mouse colado na borda de baixo até a barra aparecer
const BARRA_SOME = 370;          // ms com o mouse longe da barra até ela sumir
const FOLGA_PES = 8 / VB_A;       // o desenho termina 8 unidades (de 220) abaixo dos pés: o chão é a base dos PÉS (agora a altura é VB_A, em aranha.js)

let px = 0, py = 0, wvy = 0, area = null, bounds = null, dimJ = { l: 0, a: 0 }, pronto = false, vx = 0, uX = NaN, uY = NaN;
let noAr = false;                // está pulando ou caindo?
const modo = { dir: 0, ate: 0 }; // dir: -1 esquerda, 0 parada, 1 direita
let hover = false, interativo = false, estavaArrastando = false;

let barraVisivel = false;        // a barra de tarefas está aparecendo? (estimado pela posição do mouse)
let barraAnim = 0, chaoPrev = NaN;   // 0 = barra escondida, 1 = visível (deslizando de um para o outro)
let subir = false;               // a barra acabou de aparecer: é hora de pular
let encostouEm = 0, afastouEm = 0, mouseSy = NaN;

// ---------- Janelas do sistema (plataformas) ----------
let janelas = [];                // janelas abertas (px da tela), da mais à frente para a mais ao fundo; vem do main.js
let apoio = null;                // janela em que ela está em pé: { id, x, y } (a última posição vista)
if (window.arachne) window.arachne.aoJanelas((lista) => { janelas = lista; });

// ---------- Teia ----------
const VEL_FIO = 140;                      // velocidade de subir/descer (px/s)
const TEIA_INTERVALO = [15000, 40000];    // tempo sorteado até a próxima subida (ms)
let fase = 'chao';                        // 'chao' | 'subindo' | 'topo' | 'descendo'
let fioX = 0, fvy = 0, topoAte = 0;       // x do fio na tela, velocidade vertical, fim da espera no topo
let pendurada = false;                    // o code.js usa isto para a pose de "pendurada"
let proxTeia = performance.now() + 8000;  // primeira subida automática em ~8 s
let fioFase = 0;                          // fase das puxadas (0 a 1 = um ciclo completo de uma pata)
let proxSopro = 0;                        // quando vem a próxima brisa (ms)

// Pergunta ao main.js onde a janela está e qual é a área útil da tela
function sincronizar(e) {
    px = e.x; py = e.y; area = e.area; bounds = e.bounds;
    dimJ = { l: e.largura, a: e.altura };
    wvy = 0; noAr = false; uX = NaN; uY = NaN; pronto = true;
}
if (window.arachne) window.arachne.estado().then(sincronizar);

function chaoAtual() {
    const folga = dimJ.a * FOLGA_PES;
    return area.y + area.height - dimJ.a + folga - ALTURA_BARRA * barraAnim;
}

// Janela em cuja borda de cima a aranha pisa agora (ou null = chão da tela)
function janelaSob() {
    const folga = dimJ.a * FOLGA_PES;
    const cx = px + dimJ.l / 2;                                // centro da aranha (px da tela)
    let melhor = null, chaoMelhor = chaoAtual();               // começa no chão da tela
    janelas.forEach((j, k) => {                                // k = 0 é a janela mais à frente
        if (j.max) return;                                     // maximizada: o topo é a borda da tela
        if (cx < j.x + 10 || cx > j.x + j.w - 10) return;      // fora da janela (10 px de margem nas pontas)
        const topo = j.y - dimJ.a + folga;                     // valor de py com os pés no topo desta janela
        if (topo < bounds.y) return;                           // não cabe a aranha acima dela
        if (topo < py - 2) return;                             // a janela está acima dos pés: não vale como chão
        if (topo >= chaoMelhor) return;                        // não é mais alta que a melhor até agora
        const coberta = janelas.slice(0, k).some(o =>          // alguma janela à frente cobre o ponto do topo onde ela pisa?
            cx >= o.x && cx <= o.x + o.w && j.y >= o.y && j.y <= o.y + o.h);
        if (coberta) return;
        melhor = j; chaoMelhor = topo;
    });
    return melhor;
}

// Chão embaixo da aranha agora (valor de py)
function chaoEm() {
    const j = janelaSob();
    return j ? j.y - dimJ.a + dimJ.a * FOLGA_PES : chaoAtual();
}

// Em pé numa janela que se moveu: a aranha vai junto (a janela é o "trem")
function carona() {
    if (!apoio) return;
    const j = janelas.find(o => o.id === apoio.id);            // acha a mesma janela na lista nova
    if (!j) { apoio = null; return; }                          // a janela sumiu (fechou/minimizou): ela vai cair
    px += j.x - apoio.x; py += j.y - apoio.y;                  // repassa o deslocamento da janela
    apoio.x = j.x; apoio.y = j.y;
}

// Adivinha se a barra de tarefas está aparecendo.
function atualizarBarra(n) {
    if (!bounds || Number.isNaN(mouseSy)) return;    // sem bounds (main.js sem a troca) ou mouse ainda desconhecido

    // Barra FIXA: a área útil já é menor que a tela, então o chão já é o topo dela. Nada a fazer.
    const escondeSozinha = bounds.height - area.height < 8;
    if (!escondeSozinha) { barraVisivel = false; return; }

    const fundo = bounds.y + bounds.height;
    const naBorda = mouseSy >= fundo - 2;                    // mouse encostado na borda de baixo
    const sobreBarra = mouseSy >= fundo - ALTURA_BARRA - 6;  // mouse na região da barra

    if (!barraVisivel) {
        if (!naBorda) encostouEm = 0;
        else {
            if (!encostouEm) encostouEm = n;
            if (n - encostouEm > BARRA_ESPERA) { barraVisivel = true; subir = true; afastouEm = 0; qs = 0.06; equiV = (Math.random() < 0.5 ? -1 : 1) * 85; }
        }
    } else {
        if (sobreBarra) afastouEm = 0;
        else {
            if (!afastouEm) afastouEm = n;
            if (n - afastouEm > BARRA_SOME) { barraVisivel = false; encostouEm = 0; qs = -0.05; equiV = (Math.random() < 0.5 ? -1 : 1) * 55; }
        }
    }
}

// ---------- Laço do corpo: cair, (andar) e mover a janela ----------
let ult = performance.now();
function loopCorpo(n) {
    const dt = Math.min(0.05, (n - ult) / 1000);
    ult = n;

    if (pronto) atualizarBarra(n);

    barraAnim += ((barraVisivel ? 1 : 0) - barraAnim) * Math.min(1, dt * 18);   // desliza em ~0,2 s, como a barra

    if (pronto && (arrastando || press)) {
        vx = 0; modo.ate = n + 1500;
        if (arrastando) { estavaArrastando = true; apoio = null; if (fase !== 'chao') terminarTeia(false); }   // arrastada: corta o fio
    } else if (estavaArrastando) {                  // acabou de ser solta: descobre onde ficou
        estavaArrastando = false; pronto = false;
        window.arachne.estado().then(sincronizar);
    } else if (pronto && fase !== 'chao') {         // na teia: subir, esperar ou descer
        teiaPasso(n, dt);
    } else if (pronto) {
        carona();                                   // se a janela em que ela está mexeu, vai junto
        const chao = chaoEm(), minX = area.x, maxX = area.x + area.width - dimJ.l;
        // o chão (a barra) está deslizando: se ela estava em pé nele, vai junto, sem pulo nem queda
        if (!noAr && Math.abs(py - chaoPrev) < 1.5 && Math.abs(chao - chaoPrev) < 20) py = chao;
        chaoPrev = chao;

        // A barra acabou de aparecer e ela estava no chão antigo: pula para cima dela.
        // Energia: para subir uma altura h, a velocidade inicial é v = raiz(2·g·h). Somamos 10 px de folga.
        if (subir) {
            subir = false;
            if (!noAr && py >= chao + ALTURA_BARRA - 2) {
                wvy = -Math.sqrt(2 * GRAV * (py - chao + 10));
                noAr = true;
                if (by >= -1) bv = -300;            // as pernas se esticam no pulo
                qs = -0.1;                          // o corpo se alonga na decolagem
            }
        }

        if (noAr || py < chao - 1) {                // no ar: sobe (se foi impulsionada) e cai
            noAr = true;
            apoio = null;                           // no ar não está apoiada em nada
            wvy += GRAV * dt;
            py += wvy * dt;
            if (wvy > 0 && py >= chao) {            // descendo e tocou o chão: pousou
                if (wvy > 300) qs = 0.15;           // amassadinha
                if (wvy > 1000) set('medo', 2500);   // caiu de bem alto (~280 px): fica com medo
                py = chao; wvy = 0; noAr = false;
            }
            vx = 0;
        } else {                                    // no chão: decide se anda
            py = chao;
            const sob = janelaSob();                // em pé numa janela? lembra qual, para ir junto se ela mexer
            apoio = sob ? { id: sob.id, x: sob.x, y: sob.y } : null;
            const livre = ANDAR_SOZINHA && (emo === 'normal' || emo === 'curioso') && base !== 'sono' && !hover;
            if (livre && n > proxTeia) iniciarTeia();   // de vez em quando, sobe pela teia
            let dir = 0;
            if (livre) {
                if (n > modo.ate) {
                    if (modo.dir) { modo.dir = 0; modo.ate = n + 2500 + Math.random() * 5000; }            // para um pouco
                    else { modo.dir = Math.random() < 0.5 ? -1 : 1; modo.ate = n + 2000 + Math.random() * 4000; } // anda
                }
                if (px <= minX + 2 && modo.dir) modo.dir = 1;    // bateu na borda: volta
                if (px >= maxX - 2 && modo.dir) modo.dir = -1;
                dir = modo.dir;
            } else modo.ate = n + 800;
            vx += (dir * VEL - vx) * Math.min(1, dt * 5);        // acelera e freia suavemente
            if (!dir && Math.abs(vx) < 1) vx = 0;
        }

        const pxAntes = px;
        px = Math.max(minX, Math.min(maxX, px + vx * dt));
        andouPx += px - pxAntes;
        const X = Math.round(px), Y = Math.round(py);
        if (X !== uX || Y !== uY) { uX = X; uY = Y; window.arachne.moverJanela(X, Y); }
    }

    enviarFio();
    requestAnimationFrame(loopCorpo);
}

if (window.arachne) requestAnimationFrame(loopCorpo);   // no navegador não há janela para mover

// A janela começa "fantasma" (ignora o mouse). Só fica sólida quando o cursor está sobre o corpo.
if (window.arachne) {
    window.arachne.aoMoverMouse((x, y, sx, sy) => {
        mouseSy = sy;                                    // para detectar a barra de tarefas
        const e = document.elementFromPoint(x, y);
        hover = !!(e && e.closest('#bodyG'));            // o cursor está sobre algum pedaço da aranha?
        const quer = hover || press;                     // durante o arraste continua sólida
        if (quer !== interativo) { interativo = quer; window.arachne.interativo(quer); if (quer) act(true); }
    });
    // Clique direito: menu com "Sair"
    svg.addEventListener('contextmenu', e => { e.preventDefault(); window.arachne.menu(); });
}

// ---------- Teia: subir e descer pelo fio ----------
if (window.arachne) window.arachne.aoTesteFio(() => iniciarTeia());   // item do menu: dispara na hora

function iniciarTeia() {
    if (fase !== 'chao' || !pronto || noAr || apoio) return;
    fioX = px + dimJ.l / 2;           // o fio fica fixo neste x (centro da janela agora)
    vx = 0; fvy = 0;
    fioFase = 0;
    fase = 'subindo';
    pendurada = true;                 // liga a pose pendurada (car sobe de 0 a 1 suavemente)
}

// Termina a teia. pousou = true: chegou ao chão; false: foi arrastada (cai sozinha depois).
function terminarTeia(pousou) {
    fase = 'chao'; pendurada = false; fvy = 0;
    fioExAnt = null; fioOnda = 0; fioOndaV = 0;   // zera a onda do fio (uma vez por teia)
    proxTeia = performance.now() + TEIA_INTERVALO[0] + Math.random() * (TEIA_INTERVALO[1] - TEIA_INTERVALO[0]);
    window.arachne.fio();                                   // sem argumentos: apaga o fio
    if (pousou) { py = chaoAtual(); chaoPrev = py; qs = 0.12; }   // amassadinha ao pousar
}

// Um quadro de movimento na teia
function teiaPasso(n, dt) {
    lastAct = n;                                             // ocupada na teia: não adormece pendurada
    const chao = chaoAtual(), topo = bounds.y;
    if (n > proxSopro) { proxSopro = n + 1500 + Math.random() * 2500; pendV += (Math.random() - 0.5) * 0.8; }   // brisa: empurrão aleatório (rad/s)
    let alvo = 0;                                            // velocidade desejada (px/s); negativo = sobe

    if (fase === 'subindo') {
        alvo = -VEL_FIO * Math.min(1, (py - topo) / 120 + 0.1);   // freia ao chegar no topo
        if (py <= topo + 1) { fase = 'topo'; topoAte = n + 3000 + Math.random() * 4000; pendV = 0.5; }   // pendV: balançadinha
    } else if (fase === 'descendo') {
        alvo = VEL_FIO * Math.min(1, (chao - py) / 120 + 0.1);    // freia ao chegar no chão
        if (py >= chao - 1) { terminarTeia(true); return; }
    } else if (n > topoAte) fase = 'descendo';               // 'topo': espera pendurada

    fvy += (alvo - fvy) * Math.min(1, dt * 4);               // acelera e freia suavemente (como o vx)

    let mod = 1;                                             // ritmo do movimento (aplicado DEPOIS da suavização)
    if (fase === 'subindo') mod = 0.8 - 0.3 * Math.cos(4 * Math.PI * fioFase);   // devagar na troca de mão, rápido na puxada
    else if (fase === 'descendo') mod = 0.65 + 0.35 * Math.sin(n / 1000 * 3.4);   // desce em jatos: solta, freia, solta

    const pyAntes = py;
    py = Math.max(topo, Math.min(chao, py + fvy * mod * dt));
    if (fase === 'subindo') {
        const rr = svg.getBoundingClientRect();
        fioFase += (pyAntes - py) / (2 * PUXADA * Math.min(rr.width / VB_L, rr.height / VB_A));   // as mãos andam junto com o corpo  ← NOVO: PUXADA no lugar de 60
    }
    // balanço: a janela desliza de lado como um pêndulo preso ao topo (pend > 0 = parte de baixo vai para a ESQUERDA)
    const alto = Math.min(1, (chao - py) / 150);                           // 0 = no chão, 1 = 150 px ou mais acima
    px = fioX - dimJ.l / 2 - Math.sin(pend) * compFio() * alto;            // deslocamento lateral = L·sen(ângulo)
    px = Math.max(area.x, Math.min(area.x + area.width - dimJ.l, px));     // não sai da tela
    window.arachne.moverJanela(Math.round(px), Math.round(py));
}

// Manda o fio para o overlay: do topo da tela até o ponto onde ela "se segura" (coordenadas da TELA)
let fioOnda = 0, fioOndaV = 0, fioExAnt = null, fioTAnt = 0;   // ondulação do meio da teia (px) e sua velocidade

// Comprimento do fio (px): do topo da tela até onde a seda sai do abdômen
function compFio() {
    const r = svg.getBoundingClientRect();
    const esc = Math.min(r.width / VB_L, r.height / VB_A);                 // unidade SVG -> px
    return py + r.top + r.height * CABECA_Y + fioPonto[1] * esc - bounds.y;
}

// Manda o fio para o overlay: do topo da tela até o topo do abdômen (coordenadas da TELA)
function enviarFio() {
    if (fase === 'chao' || !pronto) return;
    const r = svg.getBoundingClientRect();
    const esc = Math.min(r.width / VB_L, r.height / VB_A);
    const ex = px + r.left + r.width / 2 + fioPonto[0] * esc;                      // x do fim: acompanha o abdômen
    const ay = py + r.top + r.height * CABECA_Y + fioPonto[1] * esc;               // y do fim: idem

    // ondulação: quando o fim se mexe rápido de lado, o meio da teia fica para trás e depois balança até assentar
    const n = performance.now();
    const dtF = Math.min(0.05, Math.max(0.001, (n - fioTAnt) / 1000));
    const vEx = fioExAnt === null ? 0 : (ex - fioExAnt) / dtF;
    fioExAnt = ex; fioTAnt = n;
    const alvo = Math.max(-10, Math.min(10, -vEx * 0.03));
    fioOndaV += (300 * (alvo - fioOnda) - 7 * fioOndaV) * dtF;                     // mola um pouco solta: balança
    fioOnda += fioOndaV * dtF;

    window.arachne.fio(fioX, bounds.y, ex, ay, fioOnda);
    
}