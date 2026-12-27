// 1. نظام النجوم والتحميل الأولي
// هذه القيم ستأخذينها من Settings -> API بعد إنشاء المشروع
const supabaseUrl = 'https://ouwnhwqjtdrhtnajkmoo.supabase.co'; // رابط مشروعك في سوبابيز
const supabaseKey = 'sb_publishable_gJMK-5MzUUHEsO4EQ2327w_TM5UZRhh'; // Public browser key for the project

let _supabase;
let currentQuizData = []; // متغير لتخزين أسئلة الفصل الحالي

let currentChapter = null; // رقم الفصل المفتوح حالياً (null في الاختبار الشامل)
let currentExam = null;      // أسئلة الفصل بأنماطها: tf / mcq / essay
let currentMode = 'mcq';     // النمط المفتوح حالياً
let isFinalExam = false;     // هل إحنا في الاختبار الشامل؟

// هوية الطالب: تُسجَّل مرة عند الدخول وتُحفظ في المتصفح
function getStudentId() {
    try { return localStorage.getItem('ektesad_student_id'); } catch (e) { return null; }
}
function setStudentId(id) {
    try { localStorage.setItem('ektesad_student_id', id); } catch (e) { console.error('storage', e); }
}
function normalizePhone(v) {
    const ar = '٠١٢٣٤٥٦٧٨٩';
    return String(v || '').replace(/[٠-٩]/g, d => ar.indexOf(d)).replace(/[\s\-()]/g, '');
}
function ensureClient() {
    if (!_supabase && typeof supabase !== 'undefined') {
        try { _supabase = supabase.createClient(supabaseUrl, supabaseKey); } catch (e) { console.error('supabase', e); }
    }
    return _supabase;
}
function recordProgress(num) {
    const sid = getStudentId();
    if (!sid || !ensureClient()) return;
    _supabase.rpc('record_chapter', { p_student: sid, p_chapter: num })
        .then(() => {}, e => console.error('record_chapter', e));
}
function recordQuizResult(score, total) {
    const sid = getStudentId();
    if (!sid || !ensureClient()) return;
    _supabase.rpc('record_quiz', { p_student: sid, p_chapter: currentChapter, p_score: score, p_total: total })
        .then(() => {}, e => console.error('record_quiz', e));
}

let currentCelebrationInterval = null; // لتخزين مؤقت setInterval للاحتفال
let currentCelebrationTimeout = null; // لتخزين مؤقت setTimeout لإيقاف الاحتفال
let currentResultAudio = null; // متغير لتخزين الصوت الحالي ومنع التداخل (الصدا)

// أيقونات SVG هندسية للنتائج
const iconsSVG = {
    trophy: `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="#FFD700" style="display:inline-block; vertical-align:middle; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.2));"><path d="M18 2H6a2 2 0 0 0-2 2v2c0 3.11 2.31 5.67 5.25 6.01C10.21 12.91 11 14.36 11 16v3H8v2h8v-2h-3v-3c0-1.64.79-3.09 1.75-3.99C17.69 11.67 20 9.11 20 6V4a2 2 0 0 0-2-2zM6 6V4h2v3.82C6.84 7.4 6 6.3 6 6zm12 0c0 .3-.84 1.4-2 1.82V4h2v2z"/></svg>`,
    gift: `<svg width="1em" height="1em" viewBox="0 0 24 24"><path fill="#fa2f9f" d="M5,11h14v9c0,1.1-0.9,2-2,2H7c-1.1,0-2-0.9-2-2V11z M4,8h16v3H4V8z"/><rect x="11" y="8" width="2" height="14" fill="#FFD700"/><path fill="#FFD700" d="M12,8c-3-3-6-3-6-1c0,1,2,2,6,1 M12,8c3-3,6-3,6-1c0,1-2,2-6,1"/></svg>`,
    bag: `<svg width="1.2em" height="1em" viewBox="0 0 24 24">
        <g transform="translate(-4, 4) scale(0.7)" fill="#00d2d3"><path d="M19,6h-2c0-2.76-2.24-5-5-5S7,3.24,7,6H5C3.9,6,3,6.9,3,8v12c0,1.1,0.9,2,2,2h14c1.1,0,2-0.9,2-2V8C21,6.9,20.1,6,19,6z M12,3c1.66,0,3,1.34,3,3H9C9,4.34,10.34,3,12,3z"/></g>
        <g transform="translate(2, 0) scale(0.85)" fill="#ff3f34"><path d="M19,6h-2c0-2.76-2.24-5-5-5S7,3.24,7,6H5C3.9,6,3,6.9,3,8v12c0,1.1,0.9,2,2,2h14c1.1,0,2-0.9,2-2V8C21,6.9,20.1,6,19,6z M12,3c1.66,0,3,1.34,3,3H9C9,4.34,10.34,3,12,3z"/></g>
        <g transform="translate(9, 4) scale(0.7)" fill="#ffc107"><path d="M19,6h-2c0-2.76-2.24-5-5-5S7,3.24,7,6H5C3.9,6,3,6.9,3,8v12c0,1.1,0.9,2,2,2h14c1.1,0,2-0.9,2-2V8C21,6.9,20.1,6,19,6z M12,3c1.66,0,3,1.34,3,3H9C9,4.34,10.34,3,12,3z"/></g>
    </svg>`,
    envelope: `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="black"><path d="M22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6zm-2 0l-8 5-8-5h16zm0 12H4V8l8 5 8-5v10z"/></svg>`,
    balloon: `<svg width="1em" height="1em" viewBox="0 0 24 35"><path d="M12 2a7 7 0 0 0-7 7c0 4.41 3.5 10 7 12 3.5-2 7-7.59 7-12a7 7 0 0 0-7-7z" fill="currentColor"/><path d="M12 21 v12" stroke="black" stroke-width="1.2" fill="none"/></svg>`,
    percent100: `<svg width="3em" height="1em" viewBox="0 0 100 40"><text x="0" y="32" font-family="Cairo" font-weight="900" font-size="32" fill="red">100%</text></svg>`,
    sparkle: `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor"><path d="M12,2L14.5,9.5L22,12L14.5,14.5L12,22L9.5,14.5L2,12L9.5,9.5L12,2Z"/></svg>`,
    pen: `<svg width="1.2em" height="1.2em" viewBox="0 0 24 24"><path fill="#7c3aed" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z"/><path fill="#FFD700" d="M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/><path fill="rgba(255,255,255,0.4)" d="M7 14.94l1.12-1.12l3.75 3.75L10.75 18.7z"/></svg>`,
    paper: `<svg width="1em" height="1em" viewBox="0 0 24 24"><path fill="#f8fafc" d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6z"/><path fill="#00d2d3" d="M14 2v6h6L14 2z"/><rect x="7" y="12" width="10" height="1.5" rx="0.5" fill="#00d2d3" opacity="0.3"/><rect x="7" y="15" width="10" height="1.5" rx="0.5" fill="#00d2d3" opacity="0.3"/></svg>`,
    notebook: `<svg width="1em" height="1em" viewBox="0 0 24 24"><path fill="#fa2f9f" d="M18 2H7c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/><path fill="rgba(0,0,0,0.15)" d="M5 4v16c0 1.1.9 2 2 2h1V2H7c-1.1 0-2 .9-2 2z"/><rect x="9" y="5" width="7" height="1.5" rx="0.5" fill="white" opacity="0.4"/><rect x="9" y="8" width="7" height="1.5" rx="0.5" fill="white" opacity="0.4"/></svg>`,
    idea: `<svg width="1em" height="1em" viewBox="0 0 24 24"><path fill="#ffc107" d="M12 2C8.14 2 5 5.14 5 9c0 2.38 1.2 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.8-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"/><path fill="#333" d="M9 19h6v1H9zM10 21h4v1h-4z"/></svg>`,
    slipper: `<svg width="1.2em" height="1.2em" viewBox="0 0 24 24"><path fill="#3E2723" d="M16 18c0 2.2-1.8 4-4 4H10c-2.2 0-4-1.8-4-4V8c0-3.3 2.7-6 6-6s6 2.7 6 6v10z"/><path fill="#D32F2F" d="M11 3.5L7 12h2l2-5 2 5h2L11 3.5z"/><circle cx="11" cy="4" r="1" fill="#FFD700"/></svg>`,
    failedText: `<svg width="2.5em" height="1.1em" viewBox="0 0 120 40"><rect x="5" y="5" width="110" height="30" rx="15" fill="#D32F2F"/><text x="60" y="27" text-anchor="middle" font-family="Cairo" font-weight="900" font-size="18" fill="white">ساقط !</text></svg>`,
    zeroText: `<svg width="3.2em" height="1.2em" viewBox="0 0 140 50"><circle cx="25" cy="25" r="20" fill="#D32F2F"/><path d="M18 18l14 14M32 18l-14 14" stroke="white" stroke-width="4" stroke-linecap="round"/><text x="85" y="36" text-anchor="middle" font-family="Cairo" font-weight="900" font-size="30" fill="#D32F2F">صفر</text></svg>`
};

// ---------- صوت النقاط: زر سماعة صغير جنب كل نقطة ----------
let pointAudio = null;          // الصوت الشغال حالياً
let pointAudioId = null;        // معرّف النقطة اللي بتتقرأ
let pointAudioIndex = {};       // { 1: Set(ids) } الملفات المتوفرة لكل فصل
let pointAudioLoading = {};
let audioChapter = 1;

function pointPad(n) { return (n < 10 ? '0' : '') + n; }
function pointId(si, bi, pi) {
    return 'ch' + audioChapter + '-s' + pointPad(si + 1) + '-b' + pointPad(bi + 1) + '-p' + pointPad(pi + 1);
}

function pointSpkBtn(id) {
    return '<button type="button" class="point-spk" data-audio="' + id + '" data-ch="' + audioChapter + '"' +
        ' data-src="audio/ch' + audioChapter + '/' + id + '.mp3" style="display:none"' +
        ' onclick="togglePointAudio(event, this)" title="اسمعي النقطة دي" aria-label="اسمعي النقطة دي">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
        '<path d="M3 9.5v5h4l5 4.2V5.3L7 9.5H3z"/>' +
        '<path d="M15.6 8.2a5.3 5.3 0 0 1 0 7.6v-1.7a3.6 3.6 0 0 0 0-4.2V8.2z"/>' +
        '<path d="M18.2 5.2a9 9 0 0 1 0 13.6v-1.7a7.3 7.3 0 0 0 0-10.2V5.2z"/>' +
        '</svg></button>';
}

function loadPointAudioIndex(num) {
    if (pointAudioIndex[num] || pointAudioLoading[num]) return;
    pointAudioLoading[num] = true;
    fetch('audio/ch' + num + '/index.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (list) {
            pointAudioLoading[num] = false;
            if (!Array.isArray(list) || !list.length) return;
            pointAudioIndex[num] = new Set(list.map(String));
            applyPointAudioUI(num);
        })
        .catch(function () { pointAudioLoading[num] = false; });
}

function applyPointAudioUI(num) {
    const set = pointAudioIndex[num];
    if (!set) return;
    document.querySelectorAll('.point-spk[data-ch="' + num + '"]').forEach(function (b) {
        if (set.has(b.getAttribute('data-audio'))) b.style.display = 'inline-flex';
    });
}

function stopPointAudio() {
    if (pointAudio) { try { pointAudio.pause(); pointAudio.currentTime = 0; } catch (e) {} }
    pointAudio = null; pointAudioId = null;
    document.querySelectorAll('.point-spk.playing').forEach(function (b) { b.classList.remove('playing'); });
}

function togglePointAudio(ev, btn) {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    const id = btn.getAttribute('data-audio');
    if (pointAudio && pointAudioId === id && !pointAudio.paused) { stopPointAudio(); return; }
    stopPointAudio();
    pointAudio = new Audio(btn.getAttribute('data-src'));
    pointAudioId = id;
    btn.classList.add('playing');
    pointAudio.onended = function () { btn.classList.remove('playing'); pointAudioId = null; };
    pointAudio.play().catch(function () { btn.classList.remove('playing'); pointAudioId = null; });
}

// دالة معالجة محتوى الشرح (تدعم الأجزاء المتداخلة والنقاط والفقرات)
function renderStudyContent(blocks, level = 0, ctx = null) {
    if (!blocks || blocks.length === 0) return '';
    ctx = ctx || { si: 0 };
    const bullet = level === 0 ? '🌸 ' : '🌼 ';
    return blocks.map((block, bi) => {
        if (block.type === 'point') {
            const id = block.id || pointId(ctx.si, bi, 0);
            return `<li class="pt-row" style="margin-bottom: 8px;">${bullet}<span class="pt-text">${block.text}</span>${pointSpkBtn(id)}</li>`;
        } else if (block.type === 'paragraph') {
            return `<p style="margin-bottom: 10px; line-height: 1.6;">${block.text}</p>`;
        } else if (block.type === 'sub_section') {
            return `
                <div class="accordion nested">
                    <div class="acc-header" onclick="toggleAcc(this, event)">${block.title} <span class="arrow">▼</span></div>
                    <div class="acc-content">
                        <ul style="list-style: none; padding-right: 15px;">
                            ${renderStudyContent((block.points || []).map(function (p, pi) {
                                return { type: 'point', text: p, id: pointId(ctx.si, bi, pi) };
                            }), level + 1, ctx)}
                        </ul>
                    </div>
                </div>`;
        }
        return '';
    }).join('');
}

// ---------- إبقاء الطالب مسجّل الدخول بعد إعادة تحميل الصفحة ----------
function lastChapterNumber() {
    try { return parseInt(localStorage.getItem('ektesad_last_chapter') || '1', 10) || 1; } catch (e) { return 1; }
}
function rememberChapter(num) {
    try { localStorage.setItem('ektesad_last_chapter', String(num)); } catch (e) {}
}
function restoreStudentSession() {
    const sid = getStudentId();
    if (!sid) return false;
    const ov = document.getElementById('login-overlay');
    if (ov) ov.style.display = 'none';
    const wa = document.getElementById('whatsapp-btn');
    if (wa) wa.style.display = 'block';
    const num = lastChapterNumber();
    const btns = document.querySelectorAll('.ch-btn');
    const btn = btns[num - 1] || btns[0];
    if (btn) changeCh(num, btn);
    return true;
}

// ---------- تعليم الأجزاء كمقروءة ----------
let readSet = {};          // مفاتيح الأجزاء المقروءة في الفصل المفتوح
let essayRecorded = {};    // منع تكرار تسجيل نفس السؤال المقالي

function readKey(si, ii) { return 's' + (si + 1) + 'i' + (ii + 1); }

function escapeAttr(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderStudyItems(items, si) {
    return items.map(function (it, ii) {
        const key = readKey(si, ii);
        return `
        <div class="accordion nested" data-key="${key}">
            <div class="acc-header" onclick="toggleAcc(this, event)">
                <span class="acc-title">${it.title}</span>
                <span class="acc-actions">
                    <button type="button" class="read-tick" data-key="${key}" data-title="${escapeAttr(it.title)}" onclick="toggleRead(event, this)" title="علّمي إنك خلصتي الجزء ده">✓</button>
                    <span class="arrow">▼</span>
                </span>
            </div>
            <div class="acc-content">
                <ul style="list-style: none; padding-right: 15px;">
                    ${renderStudyContent((it.points || []).map(function (p, pi) { return { type: 'point', text: p, id: pointId(si, ii, pi) }; }), 1, { si: si })}
                </ul>
            </div>
        </div>`;
    }).join('');
}

function loadReads(num) {
    readSet = {};
    applyReadUI();
    const sid = getStudentId();
    if (!sid || !ensureClient()) return;
    _supabase.rpc('get_reads', { p_student: sid, p_chapter: num }).then(function (res) {
        const arr = (res && res.data) || [];
        readSet = {};
        arr.forEach(function (k) { readSet[k] = true; });
        applyReadUI();
    }, function (e) { console.error('get_reads', e); });
}

function applyReadUI() {
    document.querySelectorAll('.read-tick').forEach(function (b) {
        b.classList.toggle('on', !!readSet[b.getAttribute('data-key')]);
    });
    updateSecCounts();
}

function updateSecCounts() {
    document.querySelectorAll('#ch-content-area > .accordion').forEach(function (sec) {
        const ticks = sec.querySelectorAll('.read-tick');
        const done = sec.querySelectorAll('.read-tick.on').length;
        const badge = sec.querySelector('.sec-count');
        if (badge) badge.textContent = ticks.length ? done + '/' + ticks.length : '';
    });
}

function toggleRead(ev, btn) {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    const key = btn.getAttribute('data-key');
    const on = !readSet[key];
    if (on) readSet[key] = true; else delete readSet[key];
    btn.classList.toggle('on', on);
    updateSecCounts();
    const sid = getStudentId();
    if (!sid || !ensureClient() || !currentChapter) return;
    if (on) {
        _supabase.rpc('record_read', { p_student: sid, p_chapter: currentChapter, p_key: key, p_title: btn.getAttribute('data-title') })
            .then(function () {}, function (e) { console.error('record_read', e); });
    } else {
        _supabase.rpc('unrecord_read', { p_student: sid, p_chapter: currentChapter, p_key: key })
            .then(function () {}, function (e) { console.error('unrecord_read', e); });
    }
}

// ---------- تسجيل محاولات الأسئلة المقالية ----------
function recordEssayResult(idx, question, answer, pct) {
    const key = String(currentChapter) + '-' + idx;
    if (essayRecorded[key]) return;
    essayRecorded[key] = true;
    const sid = getStudentId();
    if (!sid || !ensureClient() || !currentChapter) return;
    _supabase.rpc('record_essay', {
        p_student: sid, p_chapter: currentChapter, p_index: idx + 1,
        p_question: question || '', p_answer: answer || '', p_percent: pct
    }).then(function () {}, function (e) { console.error('record_essay', e); });
}

document.addEventListener('DOMContentLoaded', function() {
    // 1. تشغيل النجوم أولاً لضمان ظهور الخلفية دائماً حتى لو فشل الاتصال بقاعدة البيانات
    try {
        createStars();
    } catch (e) { console.error("Stars error:", e); }

    // 2. ربط سوبابيز بشكل آمن
    try {
        if (typeof supabase !== 'undefined') {
            _supabase = supabase.createClient(supabaseUrl, supabaseKey);
        }
    } catch (e) {
        console.error("Supabase Connection Error:", e);
    }

    // الطالب اللي سجّل قبل كده يفضل داخل المنصة بعد إعادة التحميل
    try { restoreStudentSession(); } catch (e) { console.error('restore', e); }

    if (document.getElementById('quiz-form')) document.getElementById('quiz-form').reset();
    
    // نظام المظهر التلقائي حسب إعدادات الجهاز
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)');
    if (systemPrefersDark.matches) {
        document.body.classList.add('dark-mode');
        updateThemeIconUI();
    }
    
    // استماع لتغيير إعدادات الجهاز أثناء فتح الصفحة
    systemPrefersDark.addEventListener('change', e => {
        if (e.matches) document.body.classList.add('dark-mode');
        else document.body.classList.remove('dark-mode');
        updateThemeIconUI();
    });
});

function createStars() {
    const sCont = document.getElementById('stars');
    if (!sCont) return;
    for (let i = 0; i < 40; i++) {
        let s = document.createElement('div');
        s.className = 'star';
        s.style.width = s.style.height = (Math.random() * 6 + 2) + 'px';
        s.style.left = Math.random() * 100 + '%';
        s.style.top = Math.random() * 100 + '%';
        sCont.appendChild(s);
    }
}

// 2. مخزن البيانات
// ----------------------------------------------------------------------------------
// ملاحظة هامة: هنا يمكنك تعديل الأسئلة لكل فصل وللاختبار النهائي
// - q: هو نص السؤال
// - options: هي قائمة الاختيارات (4 اختيارات)
// - correctIndex: هو رقم الإجابة الصحيحة. الرقم يبدأ من 0.
//   - 0 = الخيار الأول
//   - 1 = الخيار الثاني
//   - 2 = الخيار الثالث
//   - 3 = الخيار الرابع
//
// يمكنك نسخ وتكرار هيكل السؤال لإضافة المزيد من الأسئلة.
// ----------------------------------------------------------------------------------

// حذفنا المصفوفات الضخمة وسنعتمد على الجلب من سوبابيز

//  3. دالة الدخول
async function enter() {
    const ov = document.getElementById('login-overlay');
    if (!ov || ov.style.display === 'none') return; // منع تكرار الضغط

    const nameInput = document.getElementById('name');
    const phoneInput = document.getElementById('phone');
    const errBox = document.getElementById('login-error');
    const name = ((nameInput && nameInput.value) || '').trim();
    const phone = normalizePhone(phoneInput && phoneInput.value);
    const fail = (msg, el) => {
        if (errBox) { errBox.innerText = msg; errBox.style.display = 'block'; }
        if (el) el.focus();
    };

    if (name.length < 3) { fail('اكتبي اسمك الثلاثي من فضلك', nameInput); return; }
    if (!/^01[0125][0-9]{8}$/.test(phone)) {
        fail('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015', phoneInput);
        return;
    }
    if (errBox) errBox.style.display = 'none';

    // حفظ الطالب (أو تحديث آخر ظهور لو دخل قبل كده)
    try {
        if (ensureClient()) {
            const { data, error } = await _supabase.rpc('register_student', { p_name: name, p_phone: phone });
            if (!error && data) setStudentId(data);
            else if (error) console.error('register_student', error);
        }
    } catch (e) { console.error('register_student', e); }

    ov.style.transform = 'scale(0) rotate(720deg)';
    ov.style.opacity = '0';
    const wa = document.getElementById('whatsapp-btn');
    if (wa) wa.style.display = 'block';
    setTimeout(() => {
        ov.style.display = 'none';
        changeCh(1, document.querySelector('.ch-btn'));
    }, 1000);
}

// 4. دالة تبديل الفصول
async function changeCh(num, btn) {
    document.querySelectorAll('.ch-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentChapter = num;
    rememberChapter(num);
    document.getElementById('ch-title').innerText = 'الفصل ' + num;

    // إظهار أزرار الشرح والعملي والاختبار عند العودة للفصول العادية
    document.querySelector('.main-tabs').style.display = 'grid';

    if (!_supabase) {
        // إعادة محاولة التهيئة إذا فشلت في البداية
        _supabase = supabase.createClient(supabaseUrl, supabaseKey);
    }
    
    if (!_supabase) {
        alert("لا يمكن الاتصال بسوبابيز. تأكدي من وجود الإنترنت.");
        return;
    }

    // جلب البيانات من سوبابيز بناءً على رقم الفصل
    const { data, error } = await _supabase
        .from('chapters') 
        .select('*')
        .eq('chapter_number', num)
        .maybeSingle(); // استخدام maybeSingle أفضل لتجنب الأخطاء في حال عدم وجود بيانات

    if (error) {
        console.error("Database Error:", error);
        alert("خطأ في قاعدة البيانات: " + error.message);
        return;
    }

    if (!data) {
        console.warn("No data found for chapter:", num);
        document.getElementById('ch-content-area').innerHTML = '<p style="text-align:center;">لا يوجد محتوى لهذا الفصل في قاعدة البيانات حالياً.</p>';
        return;
    }

    // عنوان الفصل بييجي من عمود title في قاعدة البيانات
    document.getElementById('ch-title').innerText = chapterHeading(data, num);

    document.getElementById('footer-text').innerText = data.footer;

    // تسجيل أن الطالب فتح هذا الفصل
    recordProgress(num);

    // الشرح الصوتي أعلى الفصل + أنماط الأسئلة
    isFinalExam = false;
    currentExam = data.exam || null;
    currentQuizData = data.quiz || []; // أسئلة quiz القديمة احتياطي لنمط الاختيار من متعدد
    renderChapterVideo(num);
    resetQuizArea();
    renderModeChooser();

    // تحديث الشرح: يدعم الآن أجزاء رئيسية وكل جزء رئيسي يمكن أن يحتوي على أجزاء فرعية ونقاط وفقرات
    const chapterSections = Array.isArray(data.study) ? data.study : [];
    essayRecorded = {};
    stopPointAudio();
    audioChapter = num;
    if (!chapterSections.length) {
        document.getElementById('ch-content-area').innerHTML = '<p class="empty-chapter" id="empty-chapter-note">لسه ما ذاكرتهمش</p>';
    } else {
        document.getElementById('ch-content-area').innerHTML = chapterSections.map((s, si) => {
            const blocks = Array.isArray(s.content) ? s.content : [];
            const nested = blocks.length && blocks.every(b => b && b.type === 'sub_section');
            const body = nested
                ? renderStudyItems(blocks, si)
                : `<ul style="list-style: none; padding-right: 15px;">${renderStudyContent(blocks, 0, { si: si })}</ul>`;
            return `
        <div class="accordion">
            <div class="acc-header" onclick="toggleAcc(this, event)">
                <span class="acc-title">${s.title}</span>
                <span class="acc-actions">${nested ? '<span class="sec-count"></span>' : ''}<span class="arrow">▼</span></span>
            </div>
            <div class="acc-content">
                ${body}
            </div>
        </div>`;
        }).join('');
        loadReads(num);
        loadPointAudioIndex(num);
    }
    // ملاحظة: تم تغيير 's.points' إلى 's.content' في هيكل الـ JSON الجديد للشرح

    // تحديث العملي
    renderPractical(num, data);

    // تحديث الاختبار
    // الاختبار بقى بأنماط: بيتجهز من renderModeChooser
}

async function showFinalTest(btn) {
    // Set active button
    document.querySelectorAll('.ch-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentChapter = null; // الاختبار الشامل

    // جلب بيانات الاختبار النهائي من جدول خاص أو تصفية معينة
    const { data, error } = await _supabase
        .from('final_exams')
        .select('*')
        .single();

    if (error) {
        console.error("Error fetching final test:", error);
        return;
    }

    document.getElementById('footer-text').innerText = data.footer;

    // Hide other sections and show quiz section
    show('quiz');

    // إخفاء أزرار الشرح والعملي والاختبار في الاختبار النهائي
    document.querySelector('.main-tabs').style.display = 'none';

    // Populate quiz questions
    isFinalExam = true;
    currentExam = null;
    currentMode = 'mcq';
    document.getElementById('quiz-mode-chooser').style.display = 'none';
    document.getElementById('quiz-runner').style.display = 'block';
    document.getElementById('quiz-mode-title').innerText = 'الاختبار الشامل 💢';
    document.getElementById('quiz-check-btn').style.display = 'block';
    var finalBack = document.querySelector('.back-btn');
    if (finalBack) finalBack.style.display = 'none';
    renderQuiz(data.quiz || []);
}

function renderQuiz(quizData) {
    currentQuizData = quizData; // تخزين بيانات الاختبار الحالية للوصول إليها لاحقاً
    if (!quizData || quizData.length === 0) {
        document.getElementById('quiz-questions-area').innerHTML = '<p style="text-align:center;">لا توجد أسئلة متاحة حالياً.</p>';
        return;
    }
    document.getElementById('quiz-questions-area').innerHTML = quizData.map((q, i) => {
        return `
            <div class="quiz-card">
                <p><b>${q.q}</b></p>
                ${q.options.map((opt, index) => `
                    <label class="option-label">
                        <input type="radio" name="q${i}" value="${index === q.correctIndex ? 'correct' : 'wrong'}"> ${opt}
                    </label>
                `).join('')}
                <div class="feedback" id="f${i}" style="display:none; margin-top:10px; padding:10px; border-radius:10px;"></div>
                <div class="explanation-box" id="exp${i}" style="display:none; background:rgba(167, 139, 250, 0.1); padding:12px; border-radius:15px; margin-top:8px; font-size:0.95em; border-right: 4px solid var(--primary); color:var(--text);">
                    <b>💡 التوضيح:</b> ${q.explanation || 'تمت الإجابة بناءً على دروس الفصل.'}
                </div>
            </div>
        `;
    }).join('');

    document.getElementById('top-score').style.display = 'none';
    document.getElementById('gift-box').style.display = 'none';
}


// 5. وظائف التحكم والهدية
function show(id) {
    document.querySelectorAll('.content-sec').forEach(s => s.style.display = 'none');
    document.getElementById(id + '-sec').style.display = 'block';
}

function toggleAcc(header, event) { 
    if (event) event.stopPropagation();
    header.parentElement.classList.toggle('open'); 
}

function playAudio(id) { const a = document.getElementById(id); a.paused ? a.play() : a.pause(); }
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    updateThemeIconUI();
}

function updateThemeIconUI() {
    const icon = document.getElementById('theme-icon');
    if (!icon) return;
    const isDark = document.body.classList.contains('dark-mode');

    const sunSvg = `<svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M12,7c-2.76,0-5,2.24-5,5s2.24,5,5,5s5-2.24,5-5S14.76,7,12,7L12,7z M2,13l2,0c0.55,0,1-0.45,1-1s-0.45-1-1-1l-2,0 c-0.55,0-1,0.45-1,1S1.45,13,2,13z M20,13l2,0c0.55,0,1-0.45,1-1s-0.45-1-1-1l-2,0c-0.55,0-1,0.45-1,1S19.45,13,20,13z M11,2v2 c0,0.55,0.45,1,1,1s1-0.45,1-1V2c0-0.55-0.45-1-1-1S11,1.45,11,2z M11,20v2c0,0.55,0.45,1,1,1s1-0.45,1-1v-2c0-0.55-0.45-1-1-1 S11,19.45,11,20z M5.99,4.58c-0.39-0.39-1.03-0.39-1.41,0c-0.39,0.39-0.39,1.03,0,1.41l1.06,1.06c0.39,0.39,1.03,0.39,1.41,0 s0.39-1.03,0-1.41L5.99,4.58z M18.36,16.95c-0.39-0.39-1.03-0.39-1.41,0c-0.39,0.39-0.39,1.03,0,1.41l1.06,1.06 c0.39,0.39,1.03,0.39,1.41,0c0.39-0.39,0.39-1.03,0-1.41L18.36,16.95z M19.42,5.99c0.39-0.39,0.39-1.03,0-1.41 c-0.39-0.39-1.03-0.39-1.41,0l-1.06,1.06c-0.39,0.39-0.39,1.03,0,1.41s1.03,0.39,1.41,0L19.42,5.99z M7.05,18.36 c0.39-0.39,0.39-1.03,0-1.41c-0.39-0.39-1.03-0.39-1.41,0l-1.06,1.06c-0.39,0.39-0.39,1.03,0,1.41s1.03,0.39,1.41,0L7.05,18.36z"/>
    </svg>`;

    const moonSvg = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

    icon.innerHTML = isDark ? moonSvg : sunSvg;
}

function checkAnswers() {
    const cards = document.querySelectorAll('.quiz-card');
    let allAnswered = true;
    let firstUnanswered = null;

    cards.forEach(card => {
        const isChecked = card.querySelector('input:checked');
        card.classList.remove('unanswered'); // حذف الكلاس أولاً لإعادة تشغيل الأنيميشن
        if (!isChecked) {
            allAnswered = false;
            void card.offsetWidth; // سطر سحري لإجبار المتصفح على ملاحظة إعادة إضافة الكلاس
            card.classList.add('unanswered');
            if (!firstUnanswered) firstUnanswered = card;
        }
    });

    if (!allAnswered) {
        if (firstUnanswered) {
            firstUnanswered.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
    }

    // If we reach here, it means all questions are answered.
    // Now, let's calculate the score and show feedback.
    let score = 0;
    cards.forEach((card, i) => {
        const sel = card.querySelector('input:checked');
        const feed = document.getElementById('f' + i);
        const exp = document.getElementById('exp' + i);
        const question = currentQuizData[i]; // الحصول على بيانات السؤال من المخزن
        
        // We know 'sel' is not null because we checked before.
        if (sel && sel.value === 'correct') {
            score++;
            feed.className = "feedback correct-ans";
            feed.innerText = question.correctFeedback || "✅ صح!"; // استخدام النص المخصص أو الافتراضي
        } else {
            feed.className = "feedback wrong-ans";
            feed.innerText = question.wrongFeedback || "❌ حاولي تاني!"; // استخدام النص المخصص أو الافتراضي
        }
        feed.style.display = "block";
        if (exp) exp.style.display = "block"; // إظهار سبب الإجابة دائماً عند التصحيح
    });

    // Display final score, gift, etc.
    const scoreDisplay = document.getElementById('top-score');
    scoreDisplay.innerHTML = `نتيجتك: ${score} من ${cards.length} <span style="font-size:24px; line-height:1; display:inline-block; vertical-align:middle;">${iconsSVG.trophy}</span>`;
    scoreDisplay.style.display = "block";
    scoreDisplay.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // تسجيل نتيجة الاختبار للطالب
    recordQuizResult(score, cards.length);

    const gift = document.getElementById('gift-box');
    gift.style.display = "block";
    gift.setAttribute('data-score', score); // تخزين الدرجة لاستخدامها في الرسائل
    const percent = (score / cards.length) * 100;

    let iconHtml = "";
    if (percent >= 80) { 
        iconHtml = iconsSVG.gift; gift.setAttribute('data-status', 'excellent'); createCelebration('full'); 
    } else if (percent >= 50) { 
        iconHtml = iconsSVG.bag; gift.setAttribute('data-status', 'good'); createCelebration('half');
    } else { 
        iconHtml = iconsSVG.envelope; gift.setAttribute('data-status', 'low'); createCelebration('low');
    }
    gift.innerHTML = iconHtml + `<div class="click-hint">افتح</div>`;
}

function openGift() {
    const giftBox = document.getElementById('gift-box');
    const hint = giftBox.querySelector('.click-hint');

    const status = giftBox.getAttribute('data-status');
    
    // تحديد رابط الصوت: إذا كانت الحالة "low" (أقل من 50%) نستخدم رابط الصوت الخاص بكِ
    let audioSrc = 'https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3';
    if (status === 'low') {
        audioSrc = 'https://ouwnhwqjtdrhtnajkmoo.supabase.co/storage/v1/object/sign/soar/1000781880.mp3?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV85OWVkMWIyZS1jNTkxLTRkYmEtYmM3MS04OTQ2ZGZjYzQwYTEiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJzb2FyLzEwMDA3ODE4ODAubXAzIiwiaWF0IjoxNzc4ODg1Njc0LCJleHAiOjQ5MzI0ODU2NzR9.YbKCeMLbViCcRL0F8LqN7kiNqx13h9TF06hTOn-OCLQ';
    } else if (status === 'excellent') {
        // هذا هو الرابط الخاص بالهدية (النتيجة الممتازة)
        audioSrc = 'https://ouwnhwqjtdrhtnajkmoo.supabase.co/storage/v1/object/sign/soar/VID-20260516-WA0017.mp3?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV85OWVkMWIyZS1jNTkxLTRkYmEtYmM3MS04OTQ2ZGZjYzQwYTEiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJzb2FyL1ZJRC0yMDI2MDUxNi1XQTAwMTcubXAzIiwiaWF0IjoxNzc4OTQ4OTcxLCJleHAiOjQ5MzI1NDg5NzF9.4wnc6chGGofz_Pd2DWOXl-TmdsMalj87clpSLN_huxk';
    } else if (status === 'good') {
        // رابط الصوت الخاص بالشنط الثلاث (النتيجة المتوسطة)
        audioSrc = 'https://ouwnhwqjtdrhtnajkmoo.supabase.co/storage/v1/object/sign/soar/1000782723.mp3?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV85OWVkMWIyZS1jNTkxLTRkYmEtYmM3MS04OTQ2ZGZjYzQwYTEiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJzb2FyLzEwMDA3ODI3MjMubXAzIiwiaWF0IjoxNzc4OTUzMDA3LCJleHAiOjQ5MzI1NTMwMDd9.juZSn7Kwdoh4d19AML8v8kWJltIqdEEv6_Ugc-Kik_M';
    }
    
    // إيقاف أي صوت شغال حالياً قبل البدء في الجديد لمنع حدوث صدى عند الضغط المتكرر
    if (currentResultAudio) {
        currentResultAudio.pause();
        currentResultAudio.currentTime = 0;
    }

    currentResultAudio = new Audio(audioSrc);
    currentResultAudio.play().catch(e => console.log("Audio play deferred"));
    
    const score = parseInt(document.getElementById('gift-box').getAttribute('data-score'));

    let m = "";
    if (status === "excellent") {
        m = "برافووووووو";
    } else if (status === "good") {
        m = "ناقصك حته";
    } else {
        m = "ساقط !";
    }

    // تحديث النص في الصفحة بدلاً من الـ Alert المزعج
    if (hint) {
        hint.innerHTML = m;
        hint.style.cursor = "default"; // تغيير شكل الماوس لأنه تم الفتح بالفعل
    }
}

function createCelebration(type) {
    // إيقاف أي احتفال سابق وتنظيف الشاشة
    if (currentCelebrationInterval) clearInterval(currentCelebrationInterval);
    if (currentCelebrationTimeout) clearTimeout(currentCelebrationTimeout);
    document.querySelectorAll('.celebration').forEach(el => el.remove());

    // تحديد الأيقونات بناءً على نوع الاحتفال
    let iconShapes;
    if (type === 'full') {
        iconShapes = [iconsSVG.gift, iconsSVG.trophy, iconsSVG.trophy, iconsSVG.balloon, iconsSVG.balloon, iconsSVG.balloon, iconsSVG.percent100, iconsSVG.percent100, iconsSVG.percent100, iconsSVG.percent100, iconsSVG.percent100, iconsSVG.sparkle, iconsSVG.sparkle];
    } else if (type === 'half') {
        iconShapes = [iconsSVG.bag, iconsSVG.pen, iconsSVG.paper, iconsSVG.notebook, iconsSVG.idea, iconsSVG.sparkle];
    } else {
        // حالة الرسوب (ساقط/شباشب)
        iconShapes = [iconsSVG.envelope, iconsSVG.slipper, iconsSVG.slipper, iconsSVG.failedText, iconsSVG.failedText];
        const score = parseInt(document.getElementById('gift-box').getAttribute('data-score') || 0);
        if (score === 0) iconShapes.push(iconsSVG.zeroText, iconsSVG.zeroText, iconsSVG.zeroText);
    }

    const colors = ['#f472b6', '#a78bfa', '#00d2d3', '#ff3f34', '#ffc107', '#7c3aed', '#22c55e', '#3b82f6', '#f97316', '#db2777'];
    
    // دالة لإنشاء أيقونة واحدة وتسقيطها
    const spawnIcon = () => {
        const c = document.createElement('div');
        c.className = 'celebration';
        c.innerHTML = iconShapes[Math.floor(Math.random() * iconShapes.length)];
        c.style.color = colors[Math.floor(Math.random() * colors.length)];
        c.style.left = Math.random() * 95 + '%';
        c.style.animationDuration = (Math.random() * 2 + 2) + 's'; // سرعة السقوط (بين 2 إلى 4 ثواني)
        c.style.animationDelay = '0s';
        
        // تحديد الحجم: كبير جداً للهدايا، متوسط للشنط، وصغير للظرف (الرسوب)
        if (type === 'full') {
            c.style.fontSize = (Math.random() * 30 + 60) + 'px'; // 60-90 بكسل للتفوق
        } else if (type === 'half') {
            c.style.fontSize = (Math.random() * 15 + 30) + 'px'; // 30-45 بكسل للجيد
        } else {
            c.style.fontSize = (Math.random() * 10 + 15) + 'px'; // 30-45 بكسل للرسوب (رقيق جداً)
        }

        c.style.setProperty('--drift', (Math.random() * 200 - 100) + 'px');
        document.body.appendChild(c);
        
        // إزالة العنصر بعد انتهاء الأنيميشن لعدم إثقال الصفحة
        setTimeout(() => c.remove(), 4000);
    };

    // إطلاق دفعة أولى ضخمة جداً (100 أيقونة فوراً) لتحقيق الكثافة الابتدائية على مدار ثانية
    for(let i = 0; i < 36; i++) setTimeout(spawnIcon, Math.random() * 700); 

    // استمرار النزول بكثافة عالية (إطلاق 6 أيقونات دفعة واحدة كل 150 ملي ثانية)
    currentCelebrationInterval = setInterval(() => {
        for(let i = 0; i < 6; i++) spawnIcon();
    }, 150);

    // إيقاف توليد الأيقونات الجديدة بعد 30 ثانية
    currentCelebrationTimeout = setTimeout(() => {
        clearInterval(currentCelebrationInterval);
        currentCelebrationInterval = null; // مسح المرجع
        currentCelebrationTimeout = null; // مسح المرجع
    }, 4000); // دفعة قصيرة (4 ثوانٍ) بدل 30 ثانية
}

/* ============================================================
   إضافات المنصة: الشرح الصوتي أعلى الفصل + أنماط الاختبار
   (صح وغلط / اختيار من متعدد / مقالي)
   ============================================================ */

// ---------- 0) عنوان الفصل ----------
function chapterHeading(data, num) {
    const t = data && data.title ? String(data.title).trim() : '';
    return t || ('الفصل ' + num);
}

// ---------- 1) شرح الفيديو أعلى الفصل (بطاقة صغيرة تتكبّر بالضغط) ----------
function chapterVideoPath(num) {
    return 'video/chapter-' + num + '.mp4';
}

function renderChapterVideo(num) {
    const host = document.getElementById('chapter-audio');
    if (!host) return;
    host.innerHTML = `
        <div class="chapter-audio chapter-video" id="chapter-video-wrap" style="display:none;">
            <div class="audio-head">
                <span>🎬 شرح الفصل ${num} بالفيديو</span>
                <span class="audio-badge">شاهدي واقرأي</span>
            </div>
            <div class="video-box" id="video-box">
                <video id="chapter-video-player" controls preload="metadata" playsinline src="${chapterVideoPath(num)}"></video>
                <button type="button" class="video-expand" id="video-expand-btn" onclick="toggleChapterVideo()">⤢ تكبير</button>
            </div>
        </div>`;
    const player = document.getElementById('chapter-video-player');
    const wrap = document.getElementById('chapter-video-wrap');
    if (!player || !wrap) return;
    player.addEventListener('loadedmetadata', function () { wrap.style.display = 'block'; });
    player.addEventListener('error', function () { wrap.style.display = 'none'; });
}

// التكبير والتصغير: كل المقاسات في CSS تحت .chapter-video / .chapter-video.expanded
function toggleChapterVideo() {
    const wrap = document.getElementById('chapter-video-wrap');
    const btn = document.getElementById('video-expand-btn');
    if (!wrap) return;
    const big = wrap.classList.toggle('expanded');
    if (btn) btn.innerText = big ? '⤡ تصغير' : '⤢ تكبير';
}

// ---------- 1ج) صفحة العملي: أمثلة محلولة + خانة فيديو ----------
function practicalVideoPath(num) {
    return 'video/practical-' + num + '.mp4';
}

function renderPractical(num, data) {
    const area = document.getElementById('practical-content-area');
    if (!area) return;
    const items = (data && Array.isArray(data.practical)) ? data.practical : [];
    const examples = items.filter(function (p) { return p && p.kind === 'example'; });
    const legacy = items.filter(function (p) { return p && p.kind !== 'example'; });

    let html = `
        <div class="chapter-audio chapter-video practical-video" id="practical-video-wrap" style="display:none;">
            <div class="audio-head">
                <span>🎬 شرح الفصل ${num} عملي</span>
                <span class="audio-badge">شاهدي واقرأي</span>
            </div>
            <div class="video-box">
                <video id="practical-video-player" controls preload="metadata" playsinline src="${practicalVideoPath(num)}"></video>
                <button type="button" class="video-expand" onclick="togglePracticalVideo()">⤢ تكبير</button>
            </div>
        </div>`;

    if (!examples.length && !legacy.length) {
        html += '<p style="text-align:center; padding:30px; font-weight:800; color:var(--text); opacity:0.8;">الفصل ده مفيهوش عملي يا ملكة! 🌸</p>';
    }

    html += examples.map(function (p, i) {
        const steps = Array.isArray(p.steps) ? p.steps : [];
        return `
        <div class="practical-item example-item">
            <div class="example-head">
                <b>${p.title || ('مثال ' + (i + 1))}</b>
                ${p.page ? '<span class="example-page">ص ' + p.page + '</span>' : ''}
            </div>
            ${p.problem ? '<div class="example-problem">' + p.problem + '</div>' : ''}
            ${steps.length ? '<ol class="example-steps">' + steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' : ''}
            ${p.answer ? '<div class="example-answer">النتيجة: <b>' + p.answer + '</b></div>' : ''}
        </div>`;
    }).join('');

    html += legacy.map(function (p, i) {
        return `
        <div class="practical-item">
            ${p.img ? '<img src="' + p.img + '" class="prac-img">' : ''}
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <b>${p.title || ''}</b>
                ${p.audio ? '<button class="audio-btn" onclick="playAudio(\'prac' + num + '_' + i + '\')">🎙️</button>' : ''}
            </div>
            ${p.audio ? '<audio id="prac' + num + '_' + i + '" src="' + p.audio + '"></audio>' : ''}
        </div>`;
    }).join('');

    area.innerHTML = html;

    const player = document.getElementById('practical-video-player');
    const wrap = document.getElementById('practical-video-wrap');
    if (player && wrap) {
        player.addEventListener('loadedmetadata', function () { wrap.style.display = 'block'; });
        player.addEventListener('error', function () { wrap.style.display = 'none'; });
    }
}

function togglePracticalVideo() {
    const wrap = document.getElementById('practical-video-wrap');
    const btn = wrap ? wrap.querySelector('.video-expand') : null;
    if (!wrap) return;
    const big = wrap.classList.toggle('expanded');
    if (btn) btn.innerText = big ? '⤡ تصغير' : '⤢ تكبير';
}

// ---------- 2) تجهيز الأنماط الثلاثة ----------
function examBuckets() {
    const exam = currentExam || {};
    const tf = Array.isArray(exam.tf) ? exam.tf : [];
    const essay = Array.isArray(exam.essay) ? exam.essay : [];
    const mcq = (Array.isArray(exam.mcq) && exam.mcq.length) ? exam.mcq : (currentQuizData || []);
    return { tf: tf, mcq: mcq, essay: essay };
}

function modeTitle(mode) {
    if (mode === 'tf') return 'صح وغلط ✅';
    if (mode === 'essay') return 'سؤال مقالي ✍️';
    return 'اختيار من متعدد 🔤';
}

function hideQuizExtras() {
    ['top-score', 'gift-box', 'bottom-score'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
}

function resetQuizArea() {
    const chooser = document.getElementById('quiz-mode-chooser');
    const runner = document.getElementById('quiz-runner');
    if (chooser) chooser.style.display = 'grid';
    if (runner) runner.style.display = 'none';
    hideQuizExtras();
}

function renderModeChooser() {
    const chooser = document.getElementById('quiz-mode-chooser');
    if (!chooser) return;
    const b = examBuckets();
    chooser.innerHTML = `
        <button type="button" class="mode-card" onclick="startMode('tf')">
            <span class="mode-emoji">✅</span>
            <span class="mode-text">
                <span class="mode-name">صح وغلط</span>
                <span class="mode-sub">${b.tf.length ? 'عبارات قولي عليها صح ولا غلط' : 'لسه مفيش عبارات في الفصل ده'}</span>
            </span>
            <span class="mode-count">${b.tf.length}</span>
        </button>
        <button type="button" class="mode-card" onclick="startMode('mcq')">
            <span class="mode-emoji">🔤</span>
            <span class="mode-text">
                <span class="mode-name">اختيار من متعدد</span>
                <span class="mode-sub">${b.mcq.length ? 'اختاري الإجابة الصحيحة من الاختيارات' : 'لسه مفيش أسئلة في الفصل ده'}</span>
            </span>
            <span class="mode-count">${b.mcq.length}</span>
        </button>
        <button type="button" class="mode-card" onclick="startMode('essay')">
            <span class="mode-emoji">✍️</span>
            <span class="mode-text">
                <span class="mode-name">مقالي</span>
                <span class="mode-sub">اكتبي إجابتك، وبعدها شوفي نسبة التطابق والإجابة النموذجية</span>
            </span>
            <span class="mode-count">${b.essay.length}</span>
        </button>`;
    chooser.style.display = 'grid';
}

function startMode(mode) {
    const b = examBuckets();
    const list = b[mode] || [];
    currentMode = mode;
    const chooser = document.getElementById('quiz-mode-chooser');
    if (chooser) chooser.style.display = 'none';
    const runner = document.getElementById('quiz-runner');
    if (runner) runner.style.display = 'block';
    document.getElementById('quiz-mode-title').innerText = modeTitle(mode);
    var backBtn = document.querySelector('.back-btn');
    if (backBtn) backBtn.style.display = 'inline-block';
    hideQuizExtras();
    document.querySelectorAll('.celebration').forEach(function (el) { el.remove(); });
    const checkBtn = document.getElementById('quiz-check-btn');
    if (mode === 'essay') {
        if (checkBtn) checkBtn.style.display = 'none';
        renderEssayQuestions(list);
    } else {
        if (checkBtn) checkBtn.style.display = 'block';
        renderTfOrMcq(mode, list);
    }
    const sec = document.getElementById('quiz-sec');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function backToModes() {
    const runner = document.getElementById('quiz-runner');
    if (runner) runner.style.display = 'none';
    hideQuizExtras();
    document.querySelectorAll('.celebration').forEach(function (el) { el.remove(); });
    if (currentCelebrationInterval) { clearInterval(currentCelebrationInterval); currentCelebrationInterval = null; }
    if (currentCelebrationTimeout) { clearTimeout(currentCelebrationTimeout); currentCelebrationTimeout = null; }
    if (isFinalExam) {
        isFinalExam = false;
        return;
    }
    renderModeChooser();
}

function renderTfOrMcq(mode, list) {
    const area = document.getElementById('quiz-questions-area');
    if (!list.length) {
        if (area) area.innerHTML = '<p style="text-align:center; padding:20px; font-weight:800;">لسه مفيش أسئلة بالنمط ده في الفصل. 🌸</p>';
        const cb = document.getElementById('quiz-check-btn');
        if (cb) cb.style.display = 'none';
        return;
    }
    const normalized = list.map(function (item) {
        if (mode === 'tf') {
            return {
                q: item.q,
                options: ['صح ✅', 'غلط ❌'],
                correctIndex: item.a ? 0 : 1,
                explanation: item.explanation || '',
                correctFeedback: item.correctFeedback,
                wrongFeedback: item.wrongFeedback
            };
        }
        return item;
    });
    renderQuiz(normalized);
}

// ---------- 3) النمط المقالي: نسبة التطابق + الإجابة النموذجية ----------
const AR_STOPWORDS = new Set([
    'من', 'في', 'على', 'الى', 'عن', 'ان', 'التي', 'الذي', 'هذا', 'هذه', 'هو', 'هي', 'مع',
    'او', 'ثم', 'قد', 'لا', 'ما', 'كل', 'بعض', 'كما', 'بين', 'بعد', 'قبل', 'عند', 'حتى',
    'لكن', 'اذا', 'لان', 'حيث', 'نحو', 'خلال', 'دون', 'غير', 'سوف', 'كان', 'كانت',
    'يكون', 'تكون', 'هناك', 'اي', 'ايضا', 'كذلك', 'فان', 'عليه', 'عليها', 'منه', 'منها',
    'له', 'لها', 'به', 'بها', 'بل', 'اما', 'عندما', 'بشكل', 'جدا', 'ثانيا', 'اولا',
    'ثالثا', 'مثل', 'وهو', 'وهي', 'ومن', 'وفي', 'وعلى', 'وهذا', 'وهذه', 'ذلك', 'تلك',
    'جميع', 'اكثر', 'اقل', 'يمكن', 'يجب', 'علشان', 'عشان', 'كمان', 'بس', 'ده', 'دي', 'دا'
]);

function normalizeArabic(text) {
    return String(text || '')
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // تشكيل وتطويل
        .replace(/[إأآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function stemArabic(word) {
    if (word.length <= 4) return word;
    return word
        .replace(/^(وال|بال|كال|فال|لل|ال)/, '')
        .replace(/(ات|ون|ين|ها|هم|هما|يه|ية)$/, '');
}

function arabicTokens(text) {
    return normalizeArabic(text)
        .split(' ')
        .filter(function (w) { return w && w.length > 2 && !AR_STOPWORDS.has(w); })
        .map(stemArabic);
}

function tokenVariants(word) {
    const out = [word];
    if (word.length >= 5 && 'بيتنمس'.indexOf(word[0]) !== -1) out.push(word.slice(1));
    if (word.length >= 5 && 'ومف'.indexOf(word[0]) !== -1) out.push(word.slice(1));
    return out;
}

function tokensSimilar(a, b) {
    if (a === b) return true;
    return a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4);
}

function matchPercent(answerText, modelText, keywords) {
    const answerTokens = arabicTokens(answerText);
    const modelTokens = arabicTokens(modelText);
    if (!answerTokens.length || !modelTokens.length) return 0;
    const aSet = new Set(answerTokens);
    const mSet = new Set(modelTokens);
    const shared = new Set();
    mSet.forEach(function (m) {
        const mv = tokenVariants(m);
        for (const a of aSet) {
            const av = tokenVariants(a);
            let hit = false;
            for (const x of av) {
                for (const y of mv) {
                    if (tokensSimilar(x, y)) { hit = true; break; }
                }
                if (hit) break;
            }
            if (hit) { shared.add(m); break; }
        }
    });
    const recall = shared.size / mSet.size;
    const unionSize = new Set(answerTokens.concat(modelTokens)).size;
    const jaccard = shared.size / unionSize;
    let score = 0.8 * Math.pow(recall, 0.8) + 0.2 * jaccard;
    if (Array.isArray(keywords) && keywords.length) {
        const na = normalizeArabic(answerText);
        const hits = keywords.filter(function (k) { return na.indexOf(normalizeArabic(k)) !== -1; }).length;
        score = 0.65 * score + 0.35 * (hits / keywords.length);
    }
    return Math.max(0, Math.min(100, Math.round(100 * score)));
}

function renderEssayQuestions(list) {
    const area = document.getElementById('quiz-questions-area');
    if (!area) return;
    if (!list.length) {
        area.innerHTML = '<p style="text-align:center; padding:20px; font-weight:800;">لسه مفيش أسئلة مقالية في الفصل. 🌸</p>';
        return;
    }
    currentQuizData = list;
    area.innerHTML = list.map(function (item, i) {
        return `
        <div class="quiz-card essay-card">
            <p class="essay-q"><b>${i + 1}. ${item.q}</b></p>
            <textarea class="essay-input" id="essay${i}" placeholder="اكتبي إجابتك هنا بالتفصيل…"></textarea>
            <button type="button" class="essay-btn" onclick="revealEssay(${i})">قارني إجابتي بالإجابة النموذجية</button>
            <div class="essay-result" id="eres${i}"></div>
        </div>`;
    }).join('');
}

function revealEssay(i) {
    const item = currentQuizData[i] || {};
    const box = document.getElementById('eres' + i);
    const input = document.getElementById('essay' + i);
    if (!box) return;
    const userText = input ? input.value : '';
    if (!userText.trim()) {
        box.style.display = 'block';
        box.innerHTML = '<div class="essay-warn">اكتبي إجابتك الأول عشان نقدر نقارنها. ✍️</div>';
        return;
    }
    const pct = matchPercent(userText, item.model || '', item.keywords);
    try { recordEssayResult(i, item.q, userText, pct); } catch (e) { console.error('record_essay', e); }
    const normUser = normalizeArabic(userText);
    const keywords = Array.isArray(item.keywords) ? item.keywords : [];
    const chips = keywords.map(function (k) {
        const ok = normUser.indexOf(normalizeArabic(k)) !== -1;
        return '<span class="kw ' + (ok ? 'ok' : 'miss') + '">' + (ok ? '✓ ' : '• ') + k + '</span>';
    }).join('');
    box.innerHTML = `
        <div class="match-row">
            <div class="match-num">${pct}%</div>
            <div class="match-body">
                <div class="match-label">نسبة التطابق مع الإجابة النموذجية</div>
                <div class="match-bar"><div class="match-fill" style="width:${pct}%"></div></div>
            </div>
        </div>
        ${chips ? '<div class="kw-wrap">' + chips + '</div>' : ''}
        <div class="model-box"><h4>الإجابة النموذجية</h4><div class="model-text">${item.model || '—'}</div></div>
        <div class="match-note">النسبة تقديرية على أساس الكلمات والمعاني الأساسية — قارني إجابتك بالنموذج وقدّري بنفسك.</div>`;
    box.style.display = 'block';
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
