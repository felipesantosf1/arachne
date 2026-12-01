const svgNS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('spiderSvg');
const legsLayer = document.getElementById('legs-layer');
const legsBack = document.getElementById('legs-back');   // patas de trás penduradas: atrás do abdômen
const legGroups = [];            // o <g> de cada perna, na mesma ordem de legObjs

const COLORS = {
    armorDark: '#0b0b0f',
    armorBorder: '#52525b',
    pistonMetal: '#71717a',
    jointShell: '#121216'
};

// ---------- Tamanho do desenho ----------
const VB_L = 360, VB_A = 265;    // largura e altura do viewBox (unid. SVG)
const CABECA_Y = 0.698;          // onde fica o centro da cabeça na altura da janela (185 / 265)

// Pose de DESCANSO (coordenadas originais, absolutas).
const legs = [
    // === LADO ESQUERDO ===
    { side: -1, root: [386, 232], knee: [324, 166], ankle: [280, 212], tip: [256, 256], scale: 0.90 },
    { side: -1, root: [382, 244], knee: [312, 194], ankle: [272, 244], tip: [254, 286], scale: 0.96 },
    { side: -1, root: [382, 256], knee: [314, 224], ankle: [282, 272], tip: [272, 310], scale: 1.00 },
    { side: -1, root: [388, 268], knee: [330, 250], ankle: [306, 294], tip: [304, 326], scale: 1.04 },

    // === LADO DIREITO ===
    { side: 1, root: [426, 232], knee: [488, 166], ankle: [532, 212], tip: [556, 256], scale: 0.90 },
    { side: 1, root: [430, 244], knee: [500, 194], ankle: [540, 244], tip: [558, 286], scale: 0.96 },
    { side: 1, root: [430, 256], knee: [498, 224], ankle: [530, 272], tip: [540, 310], scale: 1.00 },
    { side: 1, root: [424, 268], knee: [482, 250], ankle: [506, 294], tip: [508, 326], scale: 1.04 }
];

function el(tag, attrs) {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
}


// PERNA = criar UMA vez, atualizar a cada quadro

// Placa de blindagem curva. Cria os elementos e devolve update(p1, p2).
function makePlate(parent, { w1, w2, arch, side, vein }) {
    const shape = el('path', {
        fill: COLORS.armorDark, stroke: COLORS.armorBorder,
        'stroke-width': 1.4, 'stroke-linejoin': 'round'
    });
    const piston = el('line', {
        stroke: COLORS.pistonMetal, 'stroke-width': 1.3,
        'stroke-opacity': 0.55, 'stroke-linecap': 'round'
    });
    parent.appendChild(shape);
    parent.appendChild(piston);

    let veinEl = null;
    if (vein) {
        veinEl = el('path', { class: 'vein', 'stroke-width': 1.4, 'stroke-opacity': 0.85, 'stroke-linecap': 'round' });
        parent.appendChild(veinEl);
    }

    return function update(p1, p2) {
        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        const len = Math.hypot(dx, dy) || 1;
        // Normal apontando para fora/cima do arco da perna
        let nx = -dy / len;
        let ny = dx / len;
        if (side === -1) { nx = -nx; ny = -ny; }

        const midX = (p1[0] + p2[0]) / 2 + nx * arch;
        const midY = (p1[1] + p2[1]) / 2 + ny * arch;

        const p1Outer = [p1[0] + nx * (w1 * 0.55), p1[1] + ny * (w1 * 0.55)];
        const p2Outer = [p2[0] + nx * (w2 * 0.55), p2[1] + ny * (w2 * 0.55)];
        const ctrlOuter = [midX + nx * ((w1 + w2) * 0.28), midY + ny * ((w1 + w2) * 0.28)];

        const p2Inner = [p2[0] - nx * (w2 * 0.45), p2[1] - ny * (w2 * 0.45)];
        const p1Inner = [p1[0] - nx * (w1 * 0.45), p1[1] - ny * (w1 * 0.45)];
        const ctrlInner = [midX - nx * ((w1 + w2) * 0.18), midY - ny * ((w1 + w2) * 0.18)];

        shape.setAttribute('d', [
            `M ${p1Outer[0]} ${p1Outer[1]}`,
            `Q ${ctrlOuter[0]} ${ctrlOuter[1]} ${p2Outer[0]} ${p2Outer[1]}`,
            `L ${p2Inner[0]} ${p2Inner[1]}`,
            `Q ${ctrlInner[0]} ${ctrlInner[1]} ${p1Inner[0]} ${p1Inner[1]}`,
            'Z'
        ].join(' '));

        // Pistão interno
        piston.setAttribute('x1', p1[0] - nx * (w1 * 0.22));
        piston.setAttribute('y1', p1[1] - ny * (w1 * 0.22));
        piston.setAttribute('x2', p2[0] - nx * (w2 * 0.22));
        piston.setAttribute('y2', p2[1] - ny * (w2 * 0.22));

        // Filete de energia
        if (veinEl) {
            const v1 = [p1[0] + dx * 0.24 + nx * (w1 * 0.2), p1[1] + dy * 0.24 + ny * (w1 * 0.2)];
            const v2 = [p1[0] + dx * 0.76 + nx * (w2 * 0.2), p1[1] + dy * 0.76 + ny * (w2 * 0.2)];
            const vCtrl = [midX + nx * ((w1 + w2) * 0.1), midY + ny * ((w1 + w2) * 0.1)];
            veinEl.setAttribute('d', `M ${v1[0]} ${v1[1]} Q ${vCtrl[0]} ${vCtrl[1]} ${v2[0]} ${v2[1]}`);
        }
    };
}

// Junta (anel metálico + núcleo de energia). Devolve update(ponto).
function makeJoint(parent, radius) {
    const shell = el('circle', { r: radius, fill: COLORS.jointShell, stroke: COLORS.pistonMetal, 'stroke-width': 1.8 });
    const core = el('circle', { r: radius * 0.42, class: 'glow' });
    parent.appendChild(shell);
    parent.appendChild(core);
    return (pt) => {
        shell.setAttribute('cx', pt[0]); shell.setAttribute('cy', pt[1]);
        core.setAttribute('cx', pt[0]); core.setAttribute('cy', pt[1]);
    };
}

// Perna completa. Devolve update(root, knee, ankle, tip).
function makeLeg(side, scale) {
    const g = el('g', {});

    const femur = makePlate(g, { w1: 10.5 * scale, w2: 7.5 * scale, arch: 7.5 * scale, side, vein: true });
    const tibia = makePlate(g, { w1: 7.4 * scale, w2: 5.0 * scale, arch: 4.5 * scale, side, vein: false });
    const tarsus = makePlate(g, { w1: 4.8 * scale, w2: 3.4 * scale, arch: 2.0 * scale, side, vein: false });

    const claw = el('path', { class: 'glow' });
    g.appendChild(claw);

    const kneeJoint = makeJoint(g, 5.4 * scale);
    const ankleJoint = makeJoint(g, 3.8 * scale);

    legsLayer.appendChild(g);
    legGroups.push(g);               // guarda o grupo para poder trocar de camada depois

    return function update(root, knee, ankle, tip) {
        femur(root, knee);
        tibia(knee, ankle);

        const dx = tip[0] - ankle[0];
        const dy = tip[1] - ankle[1];
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        let nx = -uy;
        let ny = ux;
        if (side === -1) { nx = -nx; ny = -ny; }

        const clawJoint = [tip[0] - ux * (13 * scale), tip[1] - uy * (13 * scale)];
        tarsus(ankle, clawJoint);

        // Garra curva na ponta
        const baseOuter = [clawJoint[0] + nx * (2.2 * scale), clawJoint[1] + ny * (2.2 * scale)];
        const baseInner = [clawJoint[0] - nx * (1.8 * scale), clawJoint[1] - ny * (1.8 * scale)];
        const clawCtrl = [
            (clawJoint[0] + tip[0]) / 2 + nx * (2.4 * scale),
            (clawJoint[1] + tip[1]) / 2 + ny * (2.4 * scale)
        ];
        claw.setAttribute('d',
            `M ${baseOuter[0]} ${baseOuter[1]} Q ${clawCtrl[0]} ${clawCtrl[1]} ${tip[0]} ${tip[1]} L ${baseInner[0]} ${baseInner[1]} Z`);

        kneeJoint(knee);
        ankleJoint(ankle);
    };
}

function solveIK(O, A, l1, l2, s) {
    const dx = A[0] - O[0];
    const dy = A[1] - O[1];
    const d = Math.hypot(dx, dy) || 0.001;
    // se o alvo está longe/perto demais, limitamos ao alcance possível
    const dc = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
    const a = Math.acos((l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc));
    const th = Math.atan2(dy, dx) + s * a;
    const knee = [O[0] + Math.cos(th) * l1, O[1] + Math.sin(th) * l1];
    const k = dc / d;
    const ankle = [O[0] + dx * k, O[1] + dy * k];
    return { knee, ankle };
}

// Centro da cabeça no desenho original. Subtraímos dele para ficar relativo.
const C = [406, 254];
const rel = (p) => [p[0] - C[0], p[1] - C[1]];

const CHAO_Y = 72;
const PROFUNDIDADE = 0;     // 0 = todos os pés na mesma linha (antes: 18)
const RAIZ_Y = 0.4;         // 1 = raízes das pernas espalhadas na vertical (leque); 0.4 = mais juntas
const ABD_Y = -14;          // altura do abdômen atrás da cabeça (antes: -30)

const legObjs = legs.map((l) => {
    const root = rel(l.root);
    const knee = rel(l.knee);
    const ankle = rel(l.ankle);
    const tip = rel(l.tip);

    // de que lado o joelho dobra? (olhamos a pose de descanso)
    const cross = (ankle[0] - root[0]) * (knee[1] - root[1]) - (ankle[1] - root[1]) * (knee[0] - root[0]);

    return {
        update: makeLeg(l.side, l.scale),
        root: [root[0], root[1] * RAIZ_Y],
        rest: [tip[0], CHAO_Y - (1 - (tip[1] - 2) / 70) * PROFUNDIDADE],                                          // onde o pé fica em repouso
        l1: Math.hypot(knee[0] - root[0], knee[1] - root[1]),
        l2: Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]),
        s: Math.sign(cross) || 1,
        tars: [tip[0] - ankle[0], tip[1] - ankle[1]]        // vetor tornozelo -> ponta (fixo)
    };
});

// ============================================================
// ROSTO
// ============================================================
const bodyG = document.getElementById('bodyG');
const contactsG = document.getElementById('contacts');
const head = document.getElementById('head');
const abd = document.getElementById('abd');
const abdMark = document.getElementById('abdMark');
const face = document.getElementById('face');
const ex = document.getElementById('ex');
const zzz = document.getElementById('zzz');
const shadow = document.getElementById('shadow');

const LID = '#0e0e12';   // cor da pálpebra = cor da cabeça

// Quanto cada camada se move (x, y). Ajuste aqui para sentir a perspectiva.
const PARALAXE = {
    head: [6, 2],     // cabeça: pouco
    face: [10, 3],     // olhos e presas: um pouco mais (camada da frente)
    abd: [16, 10]     // abdômen: vai no sentido OPOSTO (camada de trás)
};

// Olhos: [x, y, raio], relativos ao centro da cabeça
const EYES = [
    [-12, 1, 7.2], [12, 1, 7.2],        // 0,1: par principal
    [-23, -12, 4.6], [23, -12, 4.6],    // 2,3: par superior
    [-22, 14, 4.3], [22, 14, 4.3],      // 4,5: par inferior
    [-34, -18, 3.2], [34, -18, 3.2]     // 6,7: par externo
];

const eyes = EYES.map(([x, y, r], i) => {
    const g = el('g', {});

    // máscara circular: a pálpebra só aparece DENTRO do olho
    const clip = el('clipPath', { id: `eyeClip${i}` });
    clip.appendChild(el('circle', { r }));
    g.appendChild(clip);

    const inner = el('g', { 'clip-path': `url(#eyeClip${i})` });
    inner.appendChild(el('circle', { r, class: 'glow' }));
    inner.appendChild(el('circle', { cx: -r * 0.3, cy: -r * 0.35, r: r * 0.25, fill: '#fff7ed', opacity: 0.85 }));

    // pálpebras: dois retângulos escuros (de cima e de baixo)
    const lids = el('g', {});
    const top = el('rect', { x: -r * 2, y: -r * 2, width: r * 4, fill: LID });
    const bot = el('rect', { x: -r * 2, width: r * 4, fill: LID });
    lids.appendChild(top);
    lids.appendChild(bot);
    inner.appendChild(lids);
    g.appendChild(inner);

    // olho fechado vira um traço luminoso
    const line = el('path', {
        class: 'vein', d: `M ${-r * 0.8} 0 Q 0 ${r * 0.45} ${r * 0.8} 0`,
        'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0
    });
    g.appendChild(line);

    face.appendChild(g);
    return { x, y, r, side: x < 0 ? -1 : 1, g, top, bot, lids, line };
});

// Presas: um grupo por presa, com o pivô no topo
const fangs = [-1, 1].map((side) => {
    const g = el('g', {});
    g.appendChild(el('rect', { x: -1.8, y: 0, width: 3.6, height: 12, rx: 1.8, class: 'glow' }));
    face.appendChild(g);
    return { side, g };
});

// Gotas: lágrima (triste) e suor (medo)
const GOTA = 'M0 -9Q7 2 0 8Q-7 2 0 -9Z';
const tear = el('path', { class: 'glow', d: GOTA, opacity: 0 });
const sweat = el('path', { class: 'glow', d: GOTA, opacity: 0 });
face.appendChild(tear);
face.appendChild(sweat);

// ============================================================
// PÉS PLANTADOS E PASSOS
// ============================================================
const STEP_TIME = 0.22;                 // duração de um passo (segundos)
const STEP_LIFT = 6;                    // altura que o pé sobe durante o passo
const STEP_MIN = 12;                    // diferença mínima para dar passo (em trocas de emoção comuns)

const STEP_GAP = 0.15;                  // intervalo entre o início de um passo e o próximo
const PIVO_PEGA = -40;                  // ponto onde ela é segurada (acima da cabeça)
const WALK_LEAD = 10;                   // quanto o pé pousa À FRENTE do descanso ao andar (unid. SVG)
const WALK_GAP = 0.05;                  // intervalo entre passos ao andar (s); mais curto que STEP_GAP
let andouPx = 0;                        // quanto a janela andou desde o último quadro (px); o corpo.js soma aqui
const fh = new Array(8).fill(0);        // ângulo "atrasado" de cada perna (balanço das pernas)
let fioMix = 0, mSobe = 0, mFreia = 0;     // 0 a 1 (suavizados): pendurada no fio / subindo (pico largo) / freando
let fioPonto = [0, -109];                   // de onde a teia sai (topo do abdômen), em coordenadas da aranha; o corpo.js lê
let mSobeAlvo = 0;                         // 1 = última direção foi subir; 0 = descer. No 'topo' (esperando) mantém a última
let empFase = 0, pyAnt = NaN;              // fase do empurrão (calculada AQUI pelo movimento da janela): cresce ao descer, diminui ao subir
let pitch = 0;                              // inclinação do corpo: -1 = cabeça para baixo (pendurada, subindo ou descendo), 0 = no chão
const LEQUE = [[96, 0], [92, 22], [80, 42], [62, 58]];   // tornozelos pendurados: [x, y] das 4 patas, da frente para trás

// ---------- Papéis das patas na teia ----------
const lerp = (a, b, f) => a + (b - a) * f;   // mistura a→b (f de 0 a 1)
const ORDEM = [3, 2, 1, 0];     // pernas da FRENTE até a de TRÁS
const SUBIDA_ANIMA = true;      // true: ao subir, as patas de trás PUXAM (o ciclo da descida ao contrário). false: ficam paradas no pico, como no desenho SUBIR
const PIVO_FIO = -100;          // ponto de onde ela pende (y local): o topo do abdômen, onde a teia sai
// Empurrão das patas de TRÁS ao longo do fio (uma de cada vez)
const PUXADA = 44;              // curso de cada empurrão (unid. SVG)
const PUSH_FRAC = 0.65;         // fração do ciclo em que a pata empurra (o resto: solta e reposiciona). Acima de 0.5 sempre há uma pata no fio
const CICLO = PUXADA / PUSH_FRAC;   // quanto o corpo anda (unid. SVG) em um ciclo completo da pata. Menor = patas mais rápidas (o corpo.js usa). Assim a garra fica PARADA no fio ao empurrar (não escorrega)
const EMPURRA_BAIXO = PIVO_FIO;                // y da garra com o braço dobrado (onde a teia sai do abdômen)
const EMPURRA_ALTO = EMPURRA_BAIXO - PUXADA;   // y da garra com o braço esticado no alto
// Alvo da GARRA [x, y] relativo ao centro da cabeça (lado direito; o esquerdo é espelhado)
// Linhas: frente, meio-frente, meio-trás, trás
const POSE_DESCE = [[56, 98], [118, 23], [118, -10], [3, -134]];   // a linha "trás" é animada (empurrão); o valor é só reserva
// Pose CAÍDA das patas soltas: sem apoio, a gravidade deixa as garras mais baixas e juntas, em leque para baixo (mesmas linhas de cima)  ← NOVO
const POSE_PENDE = [[56, 98], [92, 70], [106, 42], [3, -134]];
const CAIDA = 0.7;              // 0 = pose do seu desenho (horizontal, como em pé no chão); 1 = totalmente caída pela gravidade  ← NOVO
const BALANCO_MEIO = 1;         // quanto as patas do meio reagem ao movimento e respiram sozinhas (0 = paradas)  ← NOVO
const ASSIM = [0, -3, 4, 0, 0, 5, -2, 0];   // y extra de cada perna (pelo índice 0 a 7): pequena diferença fixa que quebra a simetria entre os lados  ← NOVO
// Direção do tarso [x, y, comprimento relativo]: tornozelo → garra. null = pose de descanso
// Medidas tiradas do seu desenho: DESCER = pico estreito (tarso ~55° acima da horizontal); SUBIR = pico largo (~29°)
const TARSO_DESCE = [[0.1, 1, 1], null, null, [-0.57, -0.82, 0.4]];    // trás, descendo: tarso quase em pé e curto
const TARSO_SOBE  = [[0.1, 1, 1], null, null, [-0.87, -0.49, 0.48]];   // trás, subindo: tarso mais deitado (telhado)
let pivo = PIVO_PEGA;           // pivô atual; o desenho e o fio leem este valor

// Estado de cada pé: posição atual (x, y) NO CHÃO, e o passo em andamento
const feet = legObjs.map((leg) => ({
    x: leg.rest[0], y: leg.rest[1],
    from: [0, 0], to: [0, 0],
    t: 1,         // 1 = parado; entre 0 e 1 = dando um passo
    lift: 0
}));

// Sombrinha embaixo de cada pé: junto com a sombra do corpo, é a pista de que existe um chão.
const contacts = legObjs.map(() => {
    const c = el('ellipse', { rx: 9, ry: 1.6, fill: '#000', opacity: 0.55 });
    contactsG.appendChild(c);
    return c;
});

// Onde o pé i DEVERIA estar (postura da emoção). lead: adianta o pé ao andar
const desired = (i, lead = 0) => [legObjs[i].rest[0] * tgt.lgx + lead, legObjs[i].rest[1] * tgt.lgy];

// Uma perna só dá passo se a vizinha e a do lado oposto estiverem paradas
function canStep(i) {
    const k = i % 4;
    const vizinhas = [(i + 4) % 8];
    if (k > 0) vizinhas.push(i - 1);
    if (k < 3) vizinhas.push(i + 1);
    return vizinhas.every((j) => feet[j].t >= 1);
}

function startStep(i, to) {
    const f = feet[i];
    f.from = [f.x, f.y];
    f.to = to;
    f.t = 0;
}

// Converte um ponto do MUNDO (espaço da aranha) para o espaço LOCAL do corpo.
// É a transformação do corpo ao contrário (desfaz translate, rotate e scale).
function makeToLocal(ox, oy, rotDeg, sx, sy, pend = 0) {
    const ca = Math.cos((-rotDeg * Math.PI) / 180);
    const sa = Math.sin((-rotDeg * Math.PI) / 180);
    const cp = Math.cos((-pend * Math.PI) / 180);
    const sp = Math.sin((-pend * Math.PI) / 180);
    return (p) => {
        let x = p[0] - ox;
        let y = p[1] - oy - pivo;                    // desfaz o balanço (giro em torno do ponto de pegar)
        [x, y] = [x * cp - y * sp, x * sp + y * cp + pivo - 60];   // 60 = pivô do corpo
        const rx = x * ca - y * sa;
        const ry = x * sa + y * ca;
        return [rx / sx, ry / sy + 60];
    };
}

let nextIdle = 1.5;
let stepCooldown = 0;

// ============================================================
// DESENHA UM QUADRO. O code.js chama isto a cada frame.
//   dt, t        : tempo desde o último quadro / relógio (segundos)
//   lx, ly       : para onde ela está virada (de -1 a 1)
//   blink        : piscada (0 a 1)
//   fl           : "tremida de luz" dos olhos secundários (um valor por olho)
//   btx, bty     : deslocamento do corpo      brot : inclinação (graus)
//   bsx, bsy     : escala do corpo (respiração, amassar)
// ============================================================
function desenharAranha({ dt, t, lx, ly, blink, fl, btx, bty, brot, bsx, bsy, cabX = 0, cabY = 0, cabR = 0, cabS = 1, pend = 0, car = 0 }) {
    
    pivo = lerp(PIVO_PEGA, PIVO_FIO, fioMix);   // de onde ela pende agora
    // 1. cor da emoção
    svg.style.setProperty('--g', `hsl(${cur.h} 100% ${cur.l}%)`);

    // 1b. sombra do corpo no chão: diminui quando o corpo sobe e alarga quando ele está baixo
    const lift = Math.max(0, -bty);
    shadow.setAttribute('transform', `scale(${Math.max(0.5, 1 - lift * 0.012) + Math.max(0, cur.dy) * 0.006} 1)`);
    shadow.setAttribute('opacity', Math.max(0.35, 1 - lift * 0.03) * (1 - car));

    // 2. corpo (pivô em (0, 60): perto dos pés, assim ele gira e amassa "apoiado no chão")
    bodyG.setAttribute('transform',
        `translate(${btx} ${bty - 35 * car}) translate(0 ${pivo}) rotate(${pend}) translate(0 ${-pivo}) ` +
        `translate(0 60) rotate(${brot}) scale(${bsx} ${bsy}) translate(0 -60)`);

    // 3. efeitos: lágrima, suor, exclamação, "z Z"
    const p1 = (t * 0.5) % 1;
    const p2 = (t * 1.3) % 1;
    tear.setAttribute('transform', `translate(-13 ${10 + p1 * 28}) scale(0.55)`);
    tear.setAttribute('opacity', cur.tr * Math.sin(Math.PI * p1));
    sweat.setAttribute('transform', `translate(41 ${-22 + p2 * 24}) scale(0.5)`);
    sweat.setAttribute('opacity', cur.sw * Math.sin(Math.PI * p2));
    ex.setAttribute('opacity', cur.ex);
    zzz.setAttribute('opacity', cur.zz);

    // 4. PERNAS
    // 4-. pés parados no MUNDO: desconta o quanto a janela andou
    const r = svg.getBoundingClientRect();
    const dxSvg = andouPx / Math.min(r.width / VB_L, r.height / VB_A);   // px da janela -> unidades do SVG
    andouPx = 0;
    feet.forEach((ft) => { ft.x -= dxSvg; ft.from[0] -= dxSvg; ft.to[0] -= dxSvg; });

    const andando = Math.abs(vx) > 3;                       // vx vem do corpo.js (px/s)
    const lead = andando ? Math.sign(vx) * WALK_LEAD : 0;   // pousa à frente, na direção do movimento
    
    // 4a. decide quando um pé precisa dar um passo.
    //     Diferença pequena: o corpo se ajusta e a IK dobra os joelhos (sem passo).
    //     Dormindo/acordando (settleUntil): limite baixo, os pés se ajeitam por inteiro.
    const minDist = t < settleUntil ? 5 : STEP_MIN;
    stepCooldown -= dt;
    feet.forEach((ft, i) => {
        if (ft.t < 1 || stepCooldown > 0) return;
        const D = desired(i);
        if (Math.hypot(D[0] - ft.x, D[1] - ft.y) > minDist && canStep(i)) {
            startStep(i, desired(i, lead));                 // pousa à frente ao andar
            stepCooldown = andando ? WALK_GAP : STEP_GAP;
        }
    });

    // 4b. micropasso aleatório de vez em quando (ela parece viva parada), menos dormindo
    nextIdle -= dt;
    if (nextIdle < 0) {
        nextIdle = 1.2 + Math.random() * 2.2;
        if (emo !== 'sono' && !andando) {
            const i = Math.floor(Math.random() * feet.length);
            if (feet[i].t >= 1 && canStep(i)) {
                const D = desired(i);
                startStep(i, [D[0] + (Math.random() - 0.5) * 8, D[1] + (Math.random() - 0.5) * 5]);
            }
        }
    }

    // 4c. anda os passos em andamento, resolve a IK e redesenha cada perna
    const toLocal = makeToLocal(btx, bty - 35 * car, brot, bsx, bsy, pend);

    fioMix += ((pendurada ? 1 : 0) - fioMix) * Math.min(1, dt * 8);
    mFreia += ((fase === 'descendo' ? 1 : 0) - mFreia) * Math.min(1, dt * 6);
    if (fase === 'subindo') mSobeAlvo = 1; else if (fase === 'descendo') mSobeAlvo = 0;   // no 'topo' mantém a última direção
    mSobe += (mSobeAlvo - mSobe) * Math.min(1, dt * 6);                                   // 0 = pico estreito (descendo), 1 = pico largo (subindo)
    pitch += (fioMix * -1 - pitch) * Math.min(1, dt * 4);   // pendurada: -1 (cabeça para baixo, subindo ou descendo); no chão: 0
    const velV = Math.max(-1, Math.min(1, -fvy / 140));      // +1 subindo, -1 descendo
    const freio = 0.5 - 0.5 * Math.sin(t * 3.4);             // aperta quando o corpo freia (mesmo ritmo da descida)

    // fase do empurrão: anda junto com o CORPO (distância percorrida pela janela), nos dois sentidos
    // py = posição vertical da janela (px), vem do corpo.js. Descendo: py aumenta, a fase cresce. Subindo: a fase diminui
    const escala = Math.min(r.width / VB_L, r.height / VB_A);   // px da janela -> unidades do SVG
    if (!Number.isNaN(pyAnt) && (fase === 'subindo' || fase === 'descendo')) empFase += (py - pyAnt) / (CICLO * escala);
    pyAnt = py;                                                  // sempre atualiza, para não dar salto quando a teia começa

    legObjs.forEach((leg, i) => {
        const ft = feet[i];

        if (ft.t < 1) {
            ft.t = Math.min(1, ft.t + dt / STEP_TIME);
            const e = ft.t * ft.t * (3 - 2 * ft.t);           // começa e termina suave
            ft.x = ft.from[0] + (ft.to[0] - ft.from[0]) * e;
            ft.y = ft.from[1] + (ft.to[1] - ft.from[1]) * e;
            ft.lift = Math.sin(Math.PI * ft.t) * STEP_LIFT;   // sobe e desce no meio do passo
        } else {
            ft.lift = 0;
        }

        // pé no mundo (com um tremorzinho no medo)
        const F = [
            ft.x + (Math.random() - 0.5) * cur.sh * 0.5,
            ft.y - ft.lift + (Math.random() - 0.5) * cur.sh * 0.5
        ];
        const A = [F[0] - leg.tars[0], F[1] - leg.tars[1]];   // tornozelo = pé - tarso (fixo)

        // leva para o espaço do corpo e resolve a IK lá
        let Fl = toLocal(F);
        let Al = toLocal(A);
        if (car > 0.001) {                                      // pendurada: carregada (tateia) ou num fio (gravidade)
            const k = i % 4, lado = i < 4 ? -1 : 1;
            fh[i] += (pend - fh[i]) * Math.min(1, dt * (12 - k * 2));
            const lag = (pend - fh[i]) * 1.5;                   // atraso do balanço
            const amp = 1 + (3 - k) * 0.35;

            // modo carregada: patas tateando no ar (pé)
            const Cx = leg.rest[0] * 0.85 + lag * 0.8 + Math.sin(t * 2.2 + i * 1.3) * 7 * amp;
            const Cy = leg.rest[1] * 0.9 + 12 + Math.cos(t * 1.7 + i * 0.9) * 8 * amp;

            // modo fio: cada pata tem um PAPEL (frente, meio, trás). A pose é a mesma ao subir e ao descer
            const papel = ORDEM.indexOf(k);                      // 0 = frente ... 3 = trás
            const w = t * 2.2 + (((k % 2 === 0) === (lado < 0)) ? 0 : Math.PI);   // ritmo alternado (esq/dir)
            let gx = lado * POSE_DESCE[papel][0] + lag;          // garra x
            let gy = POSE_DESCE[papel][1] + velV * 8;            // garra y

            if (papel === 0) {                                   // FRENTE
                gy += Math.sin(w * 1.3) * 7;                     // tateia o vazio à frente
            } else if (papel === 3) {                            // TRÁS: empurra a aranha pelo fio, uma pata de cada vez
                const ph = (((empFase + (lado < 0 ? 0 : 0.5)) % 1) + 1) % 1;   // fase DESTA pata (0 a 1); a outra está meio ciclo adiante. empFase cresce ao descer e diminui ao subir (ciclo ao contrário = puxar)
                let up, arco = 0;                                // up: 0 = garra perto do abdômen, 1 = braço esticado no alto
                if (ph < PUSH_FRAC) up = ph / PUSH_FRAC;         // EMPURRA: garra presa ao fio; o corpo anda e ela "sobe" em relação a ele
                else {                                           // REPOSICIONA: solta, volta em arco e agarra de novo
                    const u = (ph - PUSH_FRAC) / (1 - PUSH_FRAC);
                    up = 1 - u * u * (3 - 2 * u);                // suave: começa e termina devagar
                    arco = Math.sin(Math.PI * u);                // 0 → 1 → 0: afasta a garra do fio no meio do caminho
                }
                if (!SUBIDA_ANIMA) { up = lerp(up, 1, mSobe); arco *= 1 - mSobe; }   // subindo sem animar: garra parada no alto, como no desenho SUBIR
                gx = lado * (3 + 12 * arco);                     // junto ao fio ao agarrar, afastada ao reposicionar
                gy = lerp(EMPURRA_BAIXO, EMPURRA_ALTO, up);
            } else {                                             // MEIO: só estabiliza. Pende pela gravidade (CAIDA) e reage de leve ao movimento  ← NOVO
                const alvoX = lerp(POSE_DESCE[papel][0], POSE_PENDE[papel][0], CAIDA);   // da pose horizontal (seu desenho) à pose caída  ← NOVO
                const alvoY = lerp(POSE_DESCE[papel][1], POSE_PENDE[papel][1], CAIDA);
                gx = lado * alvoX + lag * 0.5 * BALANCO_MEIO;    // acompanha o balanço do pêndulo, com atraso
                gy = alvoY + ASSIM[i]                            // diferença fixa entre as patas: quebra a simetria
                   + (velV * 10 + Math.sin(t * 0.9 + i * 1.9) * 3) * BALANCO_MEIO;   // atrasa em relação ao movimento (sobe ao descer, cai ao subir) + respiração lenta, defasada por perna
            }
            const Px = gx, Py = gy;                              // alvo da GARRA (a IK acha o resto)

            // direção do tarso: nas patas de trás, a garra aponta para o fio (pico estreito ao descer, largo ao subir)
            let tvx = leg.tars[0], tvy = leg.tars[1];            // vetor tornozelo → garra
            const td = TARSO_DESCE[papel], ts = TARSO_SOBE[papel];
            if (td) {
                const tl = Math.hypot(leg.tars[0], leg.tars[1]) * lerp(td[2], ts[2], mSobe);   // comprimento (mistura descer/subir)
                const dx = lerp(td[0], ts[0], mSobe) * lado, dy = lerp(td[1], ts[1], mSobe);   // direção (x espelhado por lado)
                const dn = Math.hypot(dx, dy) || 1;
                tvx += (dx / dn * tl - tvx) * fioMix;            // fioMix: só vale pendurada
                tvy += (dy / dn * tl - tvy) * fioMix;
            }

            const Hx = Cx + (Px - Cx) * fioMix, Hy = Cy + (Py - Cy) * fioMix;
            const Ha = [Hx - tvx, Hy - tvy];                     // tornozelo = garra - tarso (agora dinâmico)
            Fl = [Fl[0] + (Hx - Fl[0]) * car, Fl[1] + (Hy - Fl[1]) * car];
            Al = [Al[0] + (Ha[0] - Al[0]) * car, Al[1] + (Ha[1] - Al[1]) * car];
        } else fh[i] = pend;

        // patas de TRÁS penduradas: o joelho dobra para FORA (forma o losango em volta do abdômen)
        // s = +1 ou -1 escolhe de que lado da linha raiz→tornozelo o joelho fica; fioMix faz a troca suave
        const ladoPerna = i < 4 ? -1 : 1;
        const traseira = ORDEM.indexOf(i % 4) === 3;             // é uma das patas de TRÁS?
        const sJoelho = traseira ? lerp(leg.s, ladoPerna, fioMix) : leg.s;
        const ik = solveIK(leg.root, Al, leg.l1, leg.l2, sJoelho);

        // se a perna esticou ao máximo, a ponta acompanha o tornozelo (o pé "descola")
        const tipL = [Fl[0] + ik.ankle[0] - Al[0], Fl[1] + ik.ankle[1] - Al[1]];

        // patas de TRÁS ficam ATRÁS do abdômen enquanto penduradas: a seda sai dele e elas seguram o fio por trás
        const lay = (traseira && fioMix > 0.5 && legsBack) ? legsBack : legsLayer;   // (legsBack vazio = index.html antigo: nada muda)
        if (legGroups[i].parentNode !== lay) lay.appendChild(legGroups[i]);

        leg.update(leg.root, ik.knee, ik.ankle, tipL);

        // sombrinha de contato: some um pouco quando o pé sobe
        contacts[i].setAttribute('cx', F[0]);
        contacts[i].setAttribute('cy', ft.y + 1);
        contacts[i].setAttribute('opacity', Math.max(0.1, 0.55 - ft.lift * 0.06) * (1 - car));
    });

    // 5. perspectiva: cada camada anda uma quantidade diferente
    head.setAttribute('transform', `translate(${lx * PARALAXE.head[0] + cabX} ${ly * PARALAXE.head[1] + cur.hd + cabY - 8 * pitch}) rotate(${cabR}) scale(${cabS * (1 - 0.05 * pitch)})`);
    face.setAttribute('transform', `translate(${lx * PARALAXE.face[0]} ${ly * PARALAXE.face[1] - 18 * pitch}) scale(${1 - Math.abs(lx) * 0.1} 1)`);
    abd.setAttribute('transform', `translate(${-lx * PARALAXE.abd[0]} ${ABD_Y - ly * PARALAXE.abd[1] + 34 * pitch}) scale(${(1 - ly * 0.05) * (1 + 0.05 * pitch) * (1 + 0.04 * freio * mFreia)})`);
    
    abdMark.setAttribute('cx', -lx * 10);
    abdMark.setAttribute('cy', -ly * 8);
    abdMark.setAttribute('opacity', 0.3 + Math.max(0, -ly) * 0.5 + freio * mFreia * 0.5);   // aparece mais ao olhar para cima
    
    // 5b. ponto de onde a teia sai: topo do abdômen, passando pelas MESMAS transformações do corpo (de dentro para fora)
    {
        const sc = (1 - ly * 0.05) * (1 + 0.05 * pitch) * (1 + 0.04 * freio * mFreia);   // escala do abdômen
        let x = -lx * PARALAXE.abd[0];
        let y = ABD_Y - ly * PARALAXE.abd[1] + 34 * pitch - 58 * sc;                     // 58 = raio do abdômen
        y -= 60; x *= bsx; y *= bsy;                                                     // escala em torno do pivô (0, 60)
        const cb = Math.cos(brot * Math.PI / 180), sb = Math.sin(brot * Math.PI / 180);
        [x, y] = [x * cb - y * sb, x * sb + y * cb];                                     // inclinação do corpo
        y += 60 - pivo;
        const cp = Math.cos(pend * Math.PI / 180), sp = Math.sin(pend * Math.PI / 180);
        [x, y] = [x * cp - y * sp, x * sp + y * cp];                                     // pêndulo em torno do ponto de pegar
        y += pivo;
        fioPonto = [x + btx, y + bty - 35 * car];                                        // desloca e sobe ao pendurar
    }

    // 6. olhos e pálpebras
    const c = Math.max(cur.lt, blink);
    const closed = Math.min(1, Math.max(0, (c - 0.85) / 0.15));
    eyes.forEach((e, i) => {
        e.g.setAttribute('transform', `translate(${e.x} ${e.y}) scale(${cur.sz})`);
        e.g.setAttribute('opacity', 1 - fl[i] * 0.9);                 // olhos secundários piscando
        e.top.setAttribute('height', e.r * (1 + 2.6 * c));
        e.bot.setAttribute('y', e.r * (1 - 2 * cur.lb));
        e.bot.setAttribute('height', 2 * e.r * (1 + cur.lb));
        e.lids.setAttribute('transform', `rotate(${-e.side * cur.tk})`);
        e.line.setAttribute('opacity', closed);
    });

    // 7. presas
    fangs.forEach(({ side, g }, i) => {
        const tremor = Math.sin(t * 34 + i) * cur.fj;
        g.setAttribute('transform',
            `translate(${side * 5.4} 20) rotate(${-side * (cur.fa + tremor)}) scale(1 ${cur.fs})`);
    });
}