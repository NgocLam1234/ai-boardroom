/* AI Boardroom — ứng dụng tĩnh, không backend, không API trả phí.
 * Dữ liệu lưu trong localStorage của trình duyệt. Mọi chuyển giao giữa các AI là thủ công (sao chép / dán). */
{
'use strict';

const KEY = 'aiboardroom.v1';
const EXPERTS = {
  chatgpt: { name: 'ChatGPT', role: 'Tổng chỉ huy', color: 'var(--gpt)' },
  gemini:  { name: 'Gemini',  role: 'Chuyên gia nghiên cứu & phản biện', color: 'var(--gem)' },
  claude:  { name: 'Claude',  role: 'Kỹ sư xây dựng & bàn giao sản phẩm', color: 'var(--cla)' }
};
const WORKERS = ['gemini', 'claude'];
const STEP_NAMES = ['Yêu cầu', 'Phân công', 'Bàn giao', 'Thu kết quả', 'Nghiệm thu'];

/* ---------- Tiện ích ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nowISO = () => new Date().toISOString();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFC');
const fmtDate = iso => { try { return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } };
const fmtDay = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
const words = s => (String(s).trim().match(/\S+/g) || []).length;

/* ---------- Lưu trữ ---------- */
let storageOK = true;
function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { tasks: [], currentId: null };
    const st = JSON.parse(raw);
    if (!Array.isArray(st.tasks)) throw new Error('bad');
    st.tasks = st.tasks.map(migrate);
    return st;
  } catch (e) {
    storageOK = false;
    return { tasks: [], currentId: null };
  }
}
function saveState() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOK = true;
  } catch (e) { storageOK = false; }
  $('#storageWarn').hidden = storageOK;
  return storageOK;
}
function newTask() {
  const t = nowISO();
  return migrate({ id: uid(), createdAt: t, updatedAt: t });
}
function migrate(x) {
  return {
    id: x.id || uid(), title: x.title || '', request: x.request || '', context: x.context || '', goal: x.goal || '',
    deadline: x.deadline || '', priority: x.priority || 'Bình thường',
    createdAt: x.createdAt || nowISO(), updatedAt: x.updatedAt || nowISO(),
    plan: x.plan || '',
    use: { gemini: x.use?.gemini !== false, claude: x.use?.claude !== false },
    briefs: { gemini: x.briefs?.gemini || '', claude: x.briefs?.claude || '' },
    custom: { gemini: !!x.custom?.gemini, claude: !!x.custom?.claude },
    results: { gemini: x.results?.gemini || '', claude: x.results?.claude || '' },
    sent: { cmd: !!x.sent?.cmd, gemini: !!x.sent?.gemini, claude: !!x.sent?.claude, synth: !!x.sent?.synth },
    conclusion: x.conclusion || '', done: !!x.done, doneAt: x.doneAt || null
  };
}

let state = loadState();
const cur = () => state.tasks.find(t => t.id === state.currentId);

/* ---------- Tách nội dung phân công từ câu trả lời ChatGPT ---------- */
const HEAD_RE = /^\s*(#{1,6}\s*|\*\*|\d+[.)]\s*|[-•]\s*\*\*)?\s*(PH[ÂA]N\s+C[ÔO]NG|TI[ÊE]U\s+CH[ÍI]\s+NGHI[ỆE]M\s+THU|M[ỤU]C\s+TI[ÊE]U\s+CHUNG|R[ỦU]I\s+RO|L[ỊI]CH\s+TR[ÌI]NH)/iu;
function extractSection(plan, label) {
  const lines = norm(plan).split(/\r?\n/);
  const startRe = label === 'criteria'
    ? /TI[ÊE]U\s+CH[ÍI]\s+NGHI[ỆE]M\s+THU/iu
    : new RegExp('PH[ÂA]N\\s+C[ÔO]NG\\s*(CHO\\s*)?:?\\s*' + label, 'iu');
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i]) && lines[i].length < 120) { start = i; break; }
  }
  if (start < 0) return '';
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if ((HEAD_RE.test(lines[i]) || /^\s*#{1,6}\s+\S/.test(lines[i]) || /C[ÂA]U\s+H[ỎO]I\s+C[ẦA]N\s+L[ÀA]M\s+R[ÕO]/iu.test(lines[i])) && lines[i].length < 120) break;
    out.push(lines[i]);
  }
  return out.join('\n').replace(/^\s*[-=*_]{3,}\s*$/gm, '').trim();
}

/* ---------- Mẫu nội dung bàn giao ---------- */
function taskBlock(t) {
  const L = [];
  L.push(`TÊN NHIỆM VỤ: ${t.title.trim() || '(chưa đặt tên)'}`);
  L.push(`YÊU CẦU:\n${t.request.trim() || '(chưa nhập)'}`);
  if (t.context.trim()) L.push(`BỐI CẢNH / DỮ LIỆU SẴN CÓ:\n${t.context.trim()}`);
  if (t.goal.trim()) L.push(`KẾT QUẢ MONG MUỐN:\n${t.goal.trim()}`);
  const meta = [];
  if (t.deadline) meta.push(`Thời hạn: ${fmtDay(t.deadline)}`);
  meta.push(`Mức ưu tiên: ${t.priority}`);
  L.push(meta.join(' · '));
  return L.join('\n\n');
}
function activeWorkers(t) { return WORKERS.filter(k => t.use[k]); }

function buildCommand(t) {
  const team = activeWorkers(t);
  const teamLines = [
    '- ChatGPT (bạn): Tổng chỉ huy — phân công, nghiệm thu, kết luận cuối cùng.',
    t.use.gemini ? '- Gemini: Chuyên gia nghiên cứu, thu thập dữ kiện, phản biện, chỉ ra rủi ro.' : '',
    t.use.claude ? '- Claude: Kỹ sư xây dựng — soạn thảo/lập trình/xây dựng sản phẩm hoàn chỉnh và bàn giao.' : ''
  ].filter(Boolean).join('\n');
  const heads = team.map(k => `## PHÂN CÔNG ${EXPERTS[k].name.toUpperCase()}`);
  return `Bạn là TỔNG CHỈ HUY của AI Boardroom — một phòng họp gồm nhiều trợ lý AI làm việc theo phân công. Các AI KHÔNG kết nối trực tiếp với nhau; tôi sẽ chuyển nội dung thủ công giữa các bên.

THÀNH VIÊN:
${teamLines}

${taskBlock(t)}

VIỆC BẠN CẦN LÀM:
1. Làm rõ mục tiêu và phạm vi nhiệm vụ trong 3–5 ý.
2. Chia việc cho từng thành viên${team.length ? '' : ' (hiện chỉ có bạn — hãy tự lập kế hoạch thực hiện)'}. Với mỗi thành viên, viết đoạn giao việc cụ thể, đủ để dán thẳng cho họ: việc cần làm, đầu vào, định dạng đầu ra, độ dài mong muốn.
3. Nêu tiêu chí nghiệm thu đo lường được.
4. Nêu các câu hỏi cần tôi làm rõ (nếu có).

TRÌNH BÀY ĐÚNG CÁC TIÊU ĐỀ SAU (giữ nguyên chữ để phần mềm tự tách):
## MỤC TIÊU CHUNG
${heads.join('\n')}${heads.length ? '\n' : ''}## TIÊU CHÍ NGHIỆM THU
## CÂU HỎI CẦN LÀM RÕ`;
}

function buildBrief(t, k) {
  const assign = extractSection(t.plan, EXPERTS[k].name.toUpperCase());
  const crit = extractSection(t.plan, 'criteria');
  const role = k === 'gemini'
    ? `Bạn là CHUYÊN GIA NGHIÊN CỨU & PHẢN BIỆN trong AI Boardroom. Tổng chỉ huy (ChatGPT) giao việc cho bạn. Kết quả của bạn sẽ được chuyển lại cho Tổng chỉ huy để nghiệm thu.`
    : `Bạn là KỸ SƯ XÂY DỰNG trong AI Boardroom. Tổng chỉ huy (ChatGPT) giao việc cho bạn. Nhiệm vụ của bạn là tạo ra sản phẩm hoàn chỉnh, dùng được ngay — không chỉ là dàn ý hay ví dụ minh họa.`;
  const rules = k === 'gemini'
    ? `YÊU CẦU ĐẦU RA:
1. Dữ kiện, số liệu quan trọng — ghi nguồn và thời điểm; điều gì chưa chắc chắn phải nói rõ, không bịa số liệu.
2. Phản biện: điểm yếu, giả định rủi ro, góc nhìn trái chiều.
3. Khuyến nghị cụ thể, xếp theo mức độ ưu tiên.
4. Kết thúc bằng mục "TÓM TẮT CHO TỔNG CHỈ HUY" (tối đa 7 gạch đầu dòng).`
    : `YÊU CẦU ĐẦU RA:
1. Sản phẩm hoàn chỉnh theo đúng định dạng được giao.
2. Nêu các giả định bạn đã đặt ra và lý do.
3. Liệt kê những gì đã kiểm tra và những giới hạn còn tồn tại.
4. Kết thúc bằng mục "TÓM TẮT BÀN GIAO" (tối đa 7 gạch đầu dòng).`;
  const parts = [role, '— — —', taskBlock(t)];
  parts.push(assign
    ? `PHẦN VIỆC TỔNG CHỈ HUY GIAO CHO BẠN:\n${assign}`
    : (t.plan.trim()
      ? `KẾ HOẠCH PHÂN CÔNG CỦA TỔNG CHỈ HUY (hãy thực hiện phần dành cho ${EXPERTS[k].name}):\n${t.plan.trim()}`
      : `PHẦN VIỆC CỦA BẠN: ${k === 'gemini' ? 'Nghiên cứu, kiểm chứng và phản biện yêu cầu trên.' : 'Xây dựng sản phẩm đáp ứng yêu cầu trên.'}`));
  if (crit) parts.push(`TIÊU CHÍ NGHIỆM THU:\n${crit}`);
  parts.push(rules);
  return parts.join('\n\n');
}

function buildSynthesis(t) {
  const team = activeWorkers(t);
  const blocks = team.map(k => `===== KẾT QUẢ TỪ ${EXPERTS[k].name.toUpperCase()} (${EXPERTS[k].role}) =====\n${t.results[k].trim() || '(chưa có kết quả)'}`);
  return `Bạn là TỔNG CHỈ HUY của AI Boardroom. Dưới đây là nhiệm vụ, bản phân công bạn đã đưa ra và kết quả các thành viên gửi về. Hãy NGHIỆM THU và KẾT LUẬN.

${taskBlock(t)}

===== BẢN PHÂN CÔNG CỦA BẠN =====
${t.plan.trim() || '(không có)'}

${blocks.join('\n\n') || '(không có thành viên nào tham gia)'}

YÊU CẦU:
1. Đánh giá từng kết quả theo tiêu chí nghiệm thu: Đạt / Đạt một phần / Chưa đạt, kèm lý do ngắn.
2. Chỉ ra điểm mâu thuẫn hoặc thiếu sót giữa các thành viên và cách xử lý.
3. KẾT LUẬN CUỐI CÙNG: phương án được chọn, nêu rõ ràng, có thể hành động ngay.
4. VIỆC CẦN LÀM TIẾP: ai làm gì, thứ tự ưu tiên.
5. Nếu kết quả chưa đạt, viết sẵn yêu cầu chỉnh sửa gửi lại cho thành viên liên quan.`;
}

function buildReport(t) {
  const team = activeWorkers(t);
  const L = [`# ${t.title || 'Phiên họp chưa đặt tên'}`, '',
    `- Tạo lúc: ${fmtDate(t.createdAt)}`, `- Cập nhật: ${fmtDate(t.updatedAt)}`,
    `- Trạng thái: ${statusOf(t).label}`, t.deadline ? `- Thời hạn: ${fmtDay(t.deadline)}` : '', `- Ưu tiên: ${t.priority}`, '',
    '## Yêu cầu', t.request || '_(trống)_', ''];
  if (t.context) L.push('## Bối cảnh', t.context, '');
  if (t.goal) L.push('## Kết quả mong muốn', t.goal, '');
  L.push('## Phân công của ChatGPT', t.plan || '_(trống)_', '');
  team.forEach(k => L.push(`## Kết quả ${EXPERTS[k].name}`, t.results[k] || '_(trống)_', ''));
  L.push('## Kết luận cuối cùng', t.conclusion || '_(chưa có)_', '', '---', '_Xuất từ AI Boardroom_');
  return L.join('\n').replace(/\n{3,}/g, '\n\n');
}

/* ---------- Tiến độ ---------- */
function steps(t) {
  const team = activeWorkers(t);
  return [
    !!t.request.trim(),
    !!t.plan.trim(),
    team.length === 0 || team.every(k => t.sent[k]),
    team.length === 0 || team.every(k => t.results[k].trim()),
    t.done
  ];
}
function statusOf(t) {
  const s = steps(t);
  if (t.done) return { label: 'Hoàn tất', cls: 'ok', idx: 5 };
  const i = s.indexOf(false);
  const labels = ['Nháp', 'Chờ phân công', 'Đang bàn giao', 'Chờ kết quả', 'Chờ nghiệm thu'];
  return { label: labels[i], cls: i === 0 ? '' : 'wait', idx: i };
}
function expertStatus(t, k) {
  if (k === 'chatgpt') {
    if (t.done) return ['Đã nghiệm thu', 'ok'];
    if (t.conclusion.trim()) return ['Đã kết luận', 'ok'];
    if (t.plan.trim()) return ['Đã phân công', 'ok'];
    if (t.sent.cmd) return ['Chờ phản hồi', 'wait'];
    return ['Chờ giao', ''];
  }
  if (!t.use[k]) return ['Không tham gia', ''];
  if (t.results[k].trim()) return ['Đã có kết quả', 'ok'];
  if (t.sent[k]) return ['Đang thực hiện', 'wait'];
  return ['Chờ giao', ''];
}

/* ---------- Giao diện ---------- */
const F = {
  title: '#fTitle', request: '#fRequest', context: '#fContext', goal: '#fGoal',
  deadline: '#fDeadline', priority: '#fPriority', plan: '#fPlan', conclusion: '#fConclusion'
};
let filter = 'all';
let activeSeat = 'chatgpt';

function ensureTask() {
  if (!cur()) {
    if (state.tasks.length) state.currentId = state.tasks[0].id;
    else { const t = newTask(); state.tasks.unshift(t); state.currentId = t.id; }
  }
}

function fillForm() {
  const t = cur();
  for (const [k, sel] of Object.entries(F)) $(sel).value = t[k];
  $('#useGemini').checked = t.use.gemini;
  $('#useClaude').checked = t.use.claude;
  refreshBriefs(true);
  refresh();
}

function refreshBriefs(force) {
  const t = cur();
  for (const k of WORKERS) {
    if (!t.custom[k]) t.briefs[k] = buildBrief(t, k);
    const el = $(k === 'gemini' ? '#bGemini' : '#bClaude');
    if (force || document.activeElement !== el) el.value = t.briefs[k];
    const r = $(k === 'gemini' ? '#rGemini' : '#rClaude');
    if (force || document.activeElement !== r) r.value = t.results[k];
  }
}

function setPrompt(el, cnt, text, ready) {
  el.textContent = ready ? text : 'Nhập "Yêu cầu chi tiết" ở Bước 1 để tạo nội dung.';
  el.classList.toggle('empty', !ready);
  if (cnt) cnt.textContent = ready ? `${words(text).toLocaleString('vi-VN')} từ` : '';
}

function refresh() {
  const t = cur();
  const ready = !!t.request.trim();
  setPrompt($('#pCmd'), $('#cntCmd'), buildCommand(t), ready);
  setPrompt($('#pSyn'), $('#cntSyn'), buildSynthesis(t), ready);

  // Ghi chú tách phân công
  const pn = $('#planNote');
  if (t.plan.trim()) {
    const found = activeWorkers(t).filter(k => extractSection(t.plan, EXPERTS[k].name.toUpperCase()));
    const miss = activeWorkers(t).filter(k => !found.includes(k));
    pn.className = 'note' + (miss.length ? '' : ' ok');
    pn.textContent = (found.length ? `✓ Đã tách phần giao việc cho ${found.map(k => EXPERTS[k].name).join(', ')}. ` : '') +
      (miss.length ? `Không thấy tiêu đề "PHÂN CÔNG ${miss.map(k => EXPERTS[k].name.toUpperCase()).join('/')}" — sẽ gửi kèm toàn bộ bản phân công.` : '');
  } else pn.textContent = '';

  // Ghế chuyên gia
  for (const k of ['chatgpt', ...WORKERS]) {
    const [lbl, cls] = expertStatus(t, k);
    const st = $(`.st[data-st="${k}"]`);
    st.textContent = lbl; st.className = 'st ' + cls;
    const dot = $(`#seg button[data-x="${k}"] i`);
    if (dot) dot.className = cls;
  }
  for (const k of WORKERS) $(`.seat[data-x="${k}"]`).classList.toggle('off', !t.use[k]);

  // Stepper
  const s = steps(t); const si = statusOf(t).idx;
  $$('#stepper li').forEach((li, i) => {
    li.classList.toggle('done', s[i] && (i < si || t.done));
    li.classList.toggle('cur', i === si);
    li.setAttribute('aria-current', i === si ? 'step' : 'false');
  });

  // Khu tổng hợp
  const cards = ['chatgpt', ...activeWorkers(t)].map(k => {
    const txt = k === 'chatgpt' ? t.plan : t.results[k];
    const [lbl, cls] = k === 'chatgpt' ? (t.plan.trim() ? ['Đã phân công', 'ok'] : ['Chưa có', '']) : expertStatus(t, k);
    return `<div class="card-r" style="--c:${EXPERTS[k].color}"><h5><span>${esc(EXPERTS[k].name)}${k === 'chatgpt' ? ' · phân công' : ''}</span><span class="st ${cls}">${esc(lbl)}</span></h5>
      <p>${txt.trim() ? esc(txt.trim().slice(0, 600)) : '<i>Chưa có nội dung.</i>'}</p></div>`;
  }).join('');
  $('#collect').innerHTML = cards;

  const dn = $('#doneNote');
  $('#btnDone').textContent = t.done ? 'Mở lại phiên họp' : 'Nghiệm thu & đóng phiên';
  dn.innerHTML = t.done ? `<span class="done-banner">✓ Đã nghiệm thu lúc ${esc(fmtDate(t.doneAt))}</span>` : '';

  renderHistory();
}

function renderHistory() {
  const q = norm($('#search').value).toLowerCase().trim();
  const list = state.tasks
    .filter(t => filter === 'all' || (filter === 'done' ? t.done : !t.done))
    .filter(t => !q || norm([t.title, t.request, t.context, t.goal, t.conclusion].join(' ')).toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  $('#hist').innerHTML = list.length ? list.map(t => {
    const s = statusOf(t);
    return `<li class="${t.id === state.currentId ? 'on' : ''}"><button data-id="${esc(t.id)}">
      <span class="t">${esc(t.title.trim() || t.request.trim().slice(0, 60) || 'Phiên họp mới')}</span>
      <span class="m"><span class="st ${s.cls}">${esc(s.label)}</span>${esc(fmtDate(t.updatedAt))}</span></button></li>`;
  }).join('') : `<li class="empty">${q ? 'Không tìm thấy phiên họp phù hợp.' : 'Chưa có phiên họp nào.'}</li>`;
}

/* ---------- Lưu tự động ---------- */
let saveTimer;
function touch() {
  const t = cur(); t.updatedAt = nowISO();
  $('#saved').textContent = 'Đang lưu…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { $('#saved').textContent = saveState() ? 'Đã lưu' : 'Chưa lưu được'; }, 350);
}

/* ---------- Sao chép ---------- */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* thử cách dự phòng */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove(); return ok;
}
async function copyWithFallback(text, label) {
  if (await copyText(text)) { toast(`Đã sao chép ${label}`); return true; }
  openModal('Sao chép thủ công', `<p>Trình duyệt chặn sao chép tự động. Hãy chọn toàn bộ nội dung dưới đây và sao chép.</p>
    <textarea id="manualCopy" rows="14" readonly>${esc(text)}</textarea>`);
  const m = $('#manualCopy'); m.focus(); m.select();
  return true;
}

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- Hộp thoại ---------- */
let lastFocus = null;
function openModal(title, html) {
  lastFocus = document.activeElement;
  $('#mTitle').textContent = title; $('#mBody').innerHTML = html; $('#modal').hidden = false;
  $('#mClose').focus();
}
function closeModal() { $('#modal').hidden = true; $('#mBody').innerHTML = ''; lastFocus?.focus?.(); }
function confirmBox(title, msg, okLabel, onOk) {
  openModal(title, `<p>${esc(msg)}</p><div class="btns"><button class="btn danger" id="cOk">${esc(okLabel)}</button><button class="btn" id="cNo">Hủy</button></div>`);
  $('#cOk').onclick = () => { closeModal(); onOk(); };
  $('#cNo').onclick = closeModal;
}

function download(name, text, type) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  } catch (e) { toast('Không tải được file — hãy dùng nút Sao chép'); }
}
const slug = s => (norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'phien-hop');

function showGuide() {
  openModal('Hướng dẫn sử dụng', `
  <ol>
    <li><b>Yêu cầu:</b> nhập tên, yêu cầu chi tiết, bối cảnh, kết quả mong muốn. Chọn chuyên gia tham gia.</li>
    <li><b>Phân công:</b> ở ghế ChatGPT, bấm <b>Sao chép lệnh</b> → <b>Mở ChatGPT</b> → dán và gửi. Sao chép toàn bộ câu trả lời, dán vào ô "Bản phân công ChatGPT trả về".</li>
    <li><b>Bàn giao:</b> ứng dụng tự tách phần việc cho Gemini và Claude (dựa vào tiêu đề "PHÂN CÔNG GEMINI", "PHÂN CÔNG CLAUDE"). Bấm <b>Sao chép bàn giao</b> và dán vào từng AI. Bạn có thể sửa nội dung trước khi sao chép.</li>
    <li><b>Thu kết quả:</b> dán câu trả lời của Gemini và Claude vào ô kết quả tương ứng.</li>
    <li><b>Nghiệm thu:</b> ở Bước 5, bấm <b>Sao chép lệnh tổng hợp</b> → dán vào ChatGPT. Dán kết luận trả về rồi bấm <b>Nghiệm thu & đóng phiên</b>.</li>
  </ol>
  <h3>Mẹo</h3>
  <p>• Nên dùng nút "Copy" có sẵn dưới câu trả lời của mỗi AI để giữ nguyên định dạng.<br>
  • Nội dung tự lưu trên thiết bị này. Dữ liệu không đồng bộ giữa iPhone và máy tính — dùng <b>Sao lưu</b> để chuyển.<br>
  • Trên iPhone: Safari → Chia sẻ → "Thêm vào MH chính" để mở như ứng dụng.<br>
  • Không dán mật khẩu, số tài khoản, thông tin khách hàng định danh vào các AI.</p>`);
}

function showBackup() {
  const json = JSON.stringify({ app: 'ai-boardroom', version: 1, exportedAt: nowISO(), tasks: state.tasks }, null, 2);
  openModal('Sao lưu & khôi phục', `
    <h3>Xuất dữ liệu (${state.tasks.length} phiên họp)</h3>
    <div class="btns"><button class="btn primary" id="bkCopy">Sao chép dữ liệu</button><button class="btn" id="bkDl">Tải file .json</button></div>
    <h3>Nhập dữ liệu</h3>
    <p>Chọn file .json đã xuất hoặc dán nội dung vào ô dưới. Phiên họp trùng mã sẽ được giữ bản cập nhật mới hơn.</p>
    <input type="file" id="bkFile" accept="application/json,.json">
    <textarea id="bkText" rows="6" placeholder="Dán dữ liệu sao lưu vào đây…"></textarea>
    <div class="btns"><button class="btn accent" id="bkImport">Nhập dữ liệu</button></div>
    <p class="note" id="bkNote"></p>`);
  $('#bkCopy').onclick = () => copyWithFallback(json, 'dữ liệu sao lưu');
  $('#bkDl').onclick = () => download(`ai-boardroom-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
  $('#bkFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { $('#bkText').value = r.result; }; r.readAsText(f);
  };
  $('#bkImport').onclick = () => {
    const n = importData($('#bkText').value);
    $('#bkNote').textContent = n < 0 ? 'Dữ liệu không hợp lệ.' : `Đã nhập ${n} phiên họp.`;
    $('#bkNote').className = 'note' + (n < 0 ? '' : ' ok');
  };
}
function importData(text) {
  let data; try { data = JSON.parse(text); } catch (e) { return -1; }
  const arr = Array.isArray(data) ? data : data?.tasks;
  if (!Array.isArray(arr)) return -1;
  let n = 0;
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const t = migrate(raw);
    const i = state.tasks.findIndex(x => x.id === t.id);
    if (i < 0) { state.tasks.push(t); n++; }
    else if (t.updatedAt > state.tasks[i].updatedAt) { state.tasks[i] = t; n++; }
  }
  saveState(); fillForm();
  return n;
}

function showReport() {
  const t = cur(); const md = buildReport(t);
  openModal('Báo cáo phiên họp', `<p>Báo cáo định dạng Markdown — dán được vào Word, Notion, Zalo, email.</p>
    <div class="btns"><button class="btn primary" id="rpCopy">Sao chép báo cáo</button><button class="btn" id="rpDl">Tải file .md</button></div>
    <textarea rows="14" readonly>${esc(md)}</textarea>`);
  $('#rpCopy').onclick = () => copyWithFallback(md, 'báo cáo');
  $('#rpDl').onclick = () => download(`${slug(t.title)}.md`, md, 'text/markdown');
}

/* ---------- Ngăn lịch sử (điện thoại) ---------- */
function openSide(v) { $('#side').classList.toggle('open', v); $('#scrim').hidden = !v; }

function selectSeat(k) {
  activeSeat = k;
  $$('#seg button').forEach(b => b.classList.toggle('on', b.dataset.x === k));
  $$('.seat').forEach(s => s.classList.toggle('show', s.dataset.x === k));
}


/* ---------- Điều hướng 5 bước ---------- */
function goToStep(step) {
  const t = cur();
  const targets = {
    0: ['#secRequest', null],
    1: ['#secBoard', 'chatgpt'],
    2: ['#secBoard', t.use.gemini ? 'gemini' : 'claude'],
    3: ['#secBoard', t.use.gemini ? 'gemini' : 'claude'],
    4: ['#secSynth', null]
  };
  const [section, seat] = targets[step] || targets[0];
  if (seat) selectSeat(seat);
  const target = $(section);
  if (target) {
    const inner = step === 2
      ? (seat === 'gemini' ? '#bGemini' : '#bClaude')
      : step === 3
        ? (seat === 'gemini' ? '#rGemini' : '#rClaude')
        : null;
    const el = inner ? $(inner) : target;
    window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  }
  $$('#stepper li').forEach((li, i) => {
    li.classList.toggle('selected', i === step);
    li.setAttribute('aria-current', i === step ? 'step' : 'false');
  });
}

function switchTask(id) {
  state.currentId = id; saveState(); fillForm(); openSide(false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Sự kiện ---------- */
function bind() {
  $$('#stepper li').forEach((li, i) => {
    li.setAttribute('role', 'button');
    li.setAttribute('tabindex', '0');
    li.setAttribute('aria-label', `Mở bước ${i + 1}: ${STEP_NAMES[i]}`);
    li.addEventListener('click', () => goToStep(i));
    li.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToStep(i); }
    });
  });
  for (const [k, sel] of Object.entries(F)) {
    $(sel).addEventListener('input', e => {
      const t = cur(); t[k] = e.target.value;
      if (k === 'conclusion' && !t.conclusion.trim() && t.done) { t.done = false; t.doneAt = null; }
      touch(); refreshBriefs(false); refresh();
    });
  }
  $('#useGemini').addEventListener('change', e => { cur().use.gemini = e.target.checked; touch(); refreshBriefs(false); refresh(); });
  $('#useClaude').addEventListener('change', e => { cur().use.claude = e.target.checked; touch(); refreshBriefs(false); refresh(); });

  for (const k of WORKERS) {
    const bid = k === 'gemini' ? '#bGemini' : '#bClaude';
    const rid = k === 'gemini' ? '#rGemini' : '#rClaude';
    $(bid).addEventListener('input', e => { const t = cur(); t.briefs[k] = e.target.value; t.custom[k] = true; touch(); });
    $(rid).addEventListener('input', e => { const t = cur(); t.results[k] = e.target.value; touch(); refresh(); });
  }
  $$('[data-regen]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.regen; const t = cur(); t.custom[k] = false; touch(); refreshBriefs(true); toast(`Đã tạo lại nội dung bàn giao ${EXPERTS[k].name}`);
  }));

  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const t = cur(); const what = b.dataset.copy;
    if (!t.request.trim()) { toast('Hãy nhập Yêu cầu chi tiết trước'); $('#fRequest').focus(); return; }
    const text = what === 'cmd' ? buildCommand(t) : what === 'synth' ? buildSynthesis(t) : t.briefs[what];
    const label = what === 'cmd' ? 'lệnh phân công' : what === 'synth' ? 'lệnh tổng hợp' : `bàn giao cho ${EXPERTS[what].name}`;
    await copyWithFallback(text, label);
    t.sent[what] = true; touch(); refresh();
  }));

  $('#btnNew').addEventListener('click', () => {
    const t = newTask(); state.tasks.unshift(t); switchTask(t.id); selectSeat('chatgpt'); $('#fTitle').focus(); toast('Đã tạo phiên họp mới');
  });
  $('#btnDup').addEventListener('click', () => {
    const src = cur(); const t = migrate(JSON.parse(JSON.stringify(src)));
    Object.assign(t, { id: uid(), title: (src.title || 'Phiên họp') + ' (bản sao)', createdAt: nowISO(), updatedAt: nowISO(),
      plan: '', results: { gemini: '', claude: '' }, sent: { cmd: false, gemini: false, claude: false, synth: false },
      conclusion: '', done: false, doneAt: null, custom: { gemini: false, claude: false } });
    state.tasks.unshift(t); switchTask(t.id); toast('Đã nhân bản yêu cầu sang phiên mới');
  });
  $('#btnDel').addEventListener('click', () => {
    const t = cur();
    confirmBox('Xóa phiên họp?', `Phiên "${t.title || 'chưa đặt tên'}" sẽ bị xóa vĩnh viễn khỏi thiết bị này.`, 'Xóa', () => {
      state.tasks = state.tasks.filter(x => x.id !== t.id); state.currentId = null; ensureTask(); saveState(); fillForm(); toast('Đã xóa phiên họp');
    });
  });
  $('#btnDone').addEventListener('click', () => {
    const t = cur();
    if (t.done) { t.done = false; t.doneAt = null; touch(); refresh(); toast('Đã mở lại phiên họp'); return; }
    if (!t.conclusion.trim()) { toast('Hãy dán kết luận của ChatGPT trước'); $('#fConclusion').focus(); return; }
    t.done = true; t.doneAt = nowISO(); touch(); refresh(); toast('Đã nghiệm thu phiên họp');
  });
  $('#btnReport').addEventListener('click', showReport);

  $('#hist').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) switchTask(b.dataset.id); });
  $('#search').addEventListener('input', renderHistory);
  $$('.filters .chip').forEach(c => c.addEventListener('click', () => {
    filter = c.dataset.f; $$('.filters .chip').forEach(x => x.classList.toggle('on', x === c)); renderHistory();
  }));
  $('#seg').addEventListener('click', e => { const b = e.target.closest('button[data-x]'); if (b) selectSeat(b.dataset.x); });

  ['#btnGuide', '#btnGuide2'].forEach(s => $(s).addEventListener('click', () => { openSide(false); showGuide(); }));
  ['#btnBackup', '#btnBackup2'].forEach(s => $(s).addEventListener('click', () => { openSide(false); showBackup(); }));
  $('#btnMenu').addEventListener('click', () => openSide(true));
  $('#btnCloseSide').addEventListener('click', () => openSide(false));
  $('#scrim').addEventListener('click', () => openSide(false));
  $('#mClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(); else openSide(false); } });
  window.addEventListener('storage', e => { if (e.key === KEY) { state = loadState(); ensureTask(); fillForm(); } });
}

/* ---------- Khởi động ---------- */
$('#seg').querySelectorAll('button').forEach(b => b.insertAdjacentHTML('beforeend', '<i></i>'));
ensureTask();
bind();
fillForm();
goToStep(statusOf(cur()).idx === 5 ? 4 : Math.min(statusOf(cur()).idx, 4));
saveState();
if (!localStorage_available()) $('#storageWarn').hidden = false;
function localStorage_available() { try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } }

// Cho phép kiểm thử tự động truy cập các hàm thuần
window.__AIB = { extractSection, buildCommand, buildBrief, buildSynthesis, buildReport, steps, statusOf, importData, get state() { return state; } };
}
