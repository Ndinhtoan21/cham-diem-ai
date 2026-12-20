import type { Group, Project, Student } from '../types';
import { normKey, normWords, uid } from './util';

/** Nhóm hiển thị như một "đơn vị chấm" (dùng chung luồng ghép bài, chấm, duyệt với học sinh). */
export const groupUnits = (groups: Group[]): Student[] => groups.map((g, i) => ({ id: g.id, stt: i + 1, name: g.name }));

/** Danh sách lớp thật của bài chấm (dù đang chấm theo nhóm hay từng em). */
export const rosterOf = (p: Project): Student[] => (p.groupMode ? p.members || [] : p.students);

/** Chữ dùng trên giao diện: "nhóm" hay "HS". */
export const unitWord = (p: Project, long = false) => (p.groupMode ? 'nhóm' : long ? 'học sinh' : 'HS');

export function groupOfMember(p: Project): Map<string, Group> {
  const m = new Map<string, Group>();
  (p.groups || []).forEach((g) => g.memberIds.forEach((id) => m.set(id, g)));
  return m;
}

/** Chia tự động theo STT, mỗi nhóm `size` em (nhóm cuối có thể ít hơn). */
export function autoGroups(roster: Student[], size: number): Group[] {
  const n = Math.max(1, Math.floor(size) || 1);
  const sorted = [...roster].sort((a, b) => a.stt - b.stt);
  const out: Group[] = [];
  for (let i = 0; i < sorted.length; i += n) out.push({ id: uid(), name: `Nhóm ${out.length + 1}`, memberIds: sorted.slice(i, i + n).map((s) => s.id) });
  return out;
}

/** Chuẩn hoá tên nhóm: "1", "N1", "nhom 1" → "Nhóm 1"; giữ nguyên tên tự đặt như "Nhóm Sao Mai". */
export function groupLabel(raw: string): string {
  const t = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  const m = /^(?:nh[oóòỏõọ]m|n|group|g)?\s*0*(\d{1,3})$/i.exec(t);
  if (m) return `Nhóm ${Number(m[1])}`;
  return /^nh[oóòỏõọ]m\b/i.test(t) ? 'Nhóm' + t.slice(4) : t;
}

/** Tìm học sinh theo STT, mã HS, họ tên đầy đủ, hoặc tên gọi/tên + đệm khi chỉ có một em khớp. */
function findStudent(token: string, roster: Student[]): Student[] {
  const t = token.trim();
  if (!t) return [];
  if (/^\d{1,3}$/.test(t)) return roster.filter((s) => s.stt === Number(t));
  const k = normKey(t);
  const byCode = roster.filter((s) => s.code && normKey(s.code) === k);
  if (byCode.length) return byCode;
  const full = roster.filter((s) => normKey(s.name) === k);
  if (full.length) return full;
  const words = normWords(t);
  return roster.filter((s) => {
    const sw = normWords(s.name);
    return words.length <= sw.length && sw.slice(-words.length).join(' ') === words.join(' ');
  });
}

/** "An, Bình tách ra thành Nhóm 5", "Chi chuyển sang nhóm 2", "Dũng qua N3". */
const MOVE_RE = /^(.+?)\s+(?:được\s+)?(?:tách(?:\s+ra)?|chuyển|qua|sang|đổi)\s+(?:(?:thành|sang|qua|vào|về|lập)\s+)?(?:một\s+)?(?:nhóm\s+mới\s+)?(nh[oóòỏõọ]m\s*\S.*|(?:n|group|g)\s*\d{1,3}|\d{1,3})\s*\.?$/i;

export type GroupParse = { groups: Group[]; notes: string[]; unassigned: Student[] };

/**
 * Hiểu danh sách nhóm giáo viên dán vào. Chấp nhận:
 *  - mỗi dòng một nhóm: "Nhóm 1: Nguyễn Văn An, Trần Thị Bình, 7" (tên, tên gọi, mã HS hoặc STT; ngăn bằng dấu phẩy / chấm phẩy)
 *  - bảng copy từ Excel có cột họ tên và cột nhóm (thứ tự cột nào cũng được).
 *  - dòng ghi chú tách nhóm: "An, Bình tách ra thành Nhóm 5" / "Chi chuyển sang Nhóm 2".
 * Một em xuất hiện ở nhiều dòng thì dòng viết SAU được ưu tiên (ghi chú tách nhóm thường viết sau danh sách).
 */
export function parseGroups(text: string, roster: Student[]): GroupParse {
  const notes: string[] = [];
  const lines = text.normalize('NFC').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const pairs: { group: string; token: string; line: number }[] = [];
  const tabbed = lines.filter((l) => l.includes('\t')).length;
  if (tabbed && tabbed >= lines.length / 2) {
    let rows = lines.map((l) => l.split('\t').map((c) => c.trim()));
    if (rows.length > 1 && rows[0].some((c) => /nh[oó]m|họ|tên|ho ten/i.test(c)) && !findStudent(rows[0].find((c) => /\p{L}{2,}/u.test(c)) || '', roster).length) rows = rows.slice(1);
    const width = Math.max(...rows.map((r) => r.length));
    const score = (c: number, f: (v: string) => boolean) => rows.filter((r) => f(r[c] || '')).length;
    let nameCol = -1, best = 0;
    for (let c = 0; c < width; c++) { const n = score(c, (v) => findStudent(v, roster).length === 1 && !/^\d+$/.test(v)); if (n > best) { best = n; nameCol = c; } }
    let groupCol = -1; best = 0;
    for (let c = 0; c < width; c++) {
      if (c === nameCol) continue;
      const vals = rows.map((r) => r[c] || '').filter(Boolean);
      const distinct = new Set(vals.map(normKey)).size;
      if (vals.length && distinct < vals.length && vals.length > best) { best = vals.length; groupCol = c; }
    }
    if (nameCol < 0 || groupCol < 0) notes.push('Không nhận ra cột họ tên và cột nhóm trong bảng dán.');
    else rows.forEach((r, i) => r[groupCol] && r[nameCol] && pairs.push({ group: groupLabel(r[groupCol]), token: r[nameCol], line: i + 1 }));
  } else {
    lines.forEach((l, i) => {
      const mv = l.includes(':') ? null : MOVE_RE.exec(l);
      if (mv) { mv[1].split(/[,;]+|\s+và\s+/).map((x) => x.trim()).filter(Boolean).forEach((token) => pairs.push({ group: groupLabel(mv[2]), token, line: i + 1 })); return; }
      const m = /^([^:–\-]{1,40}?)\s*[:–\-]\s*(.+)$/.exec(l);
      if (!m) { notes.push(`Dòng ${i + 1} chưa đúng dạng "Nhóm 1: tên, tên, …": "${l.slice(0, 60)}".`); return; }
      m[2].split(/[,;]+/).map((x) => x.trim()).filter(Boolean).forEach((token) => pairs.push({ group: groupLabel(m[1]), token, line: i + 1 }));
    });
  }
  // "tách ra thành nhóm mới" không ghi số: mỗi dòng như vậy thành nhóm số kế tiếp.
  let maxNo = Math.max(0, ...pairs.map((x) => Number(/^Nhóm (\d+)$/.exec(x.group)?.[1] || 0)));
  const newByLine = new Map<number, string>();
  for (const x of pairs) {
    if (normKey(x.group) !== normKey('Nhóm mới')) continue;
    if (!newByLine.has(x.line)) newByLine.set(x.line, `Nhóm ${++maxNo}`);
    x.group = newByLine.get(x.line)!;
  }
  const byName = new Map<string, Group>();
  const taken = new Map<string, string>();
  for (const { group, token, line } of pairs) {
    const hits = findStudent(token, roster);
    if (!hits.length) { notes.push(`Dòng ${line}: không tìm thấy "${token}" trong danh sách lớp.`); continue; }
    if (hits.length > 1) { notes.push(`Dòng ${line}: "${token}" khớp nhiều em (${hits.map((h) => h.name).join(', ')}) — ghi họ tên đầy đủ hoặc STT.`); continue; }
    const st = hits[0];
    const key = normKey(group);
    const prev = taken.get(st.id);
    if (prev) {
      if (normKey(prev) === key) continue;
      const old = byName.get(normKey(prev))!;
      old.memberIds = old.memberIds.filter((id) => id !== st.id);
      notes.push(`${st.name} chuyển từ ${prev} sang ${group} (theo dòng ${line}, viết sau).`);
    }
    taken.set(st.id, group);
    if (!byName.has(key)) byName.set(key, { id: uid(), name: group, memberIds: [] });
    byName.get(key)!.memberIds.push(st.id);
  }
  const emptied = [...byName.values()].filter((g) => !g.memberIds.length);
  if (emptied.length) notes.push(`${emptied.map((g) => g.name).join(', ')} không còn ai sau khi tách nên đã bỏ.`);
  const groups = [...byName.values()].filter((g) => g.memberIds.length).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
  const unassigned = roster.filter((s) => !taken.has(s.id));
  if (groups.length && unassigned.length) notes.push(`${unassigned.length} học sinh chưa thuộc nhóm nào: ${unassigned.slice(0, 8).map((s) => s.name).join(', ')}${unassigned.length > 8 ? '…' : ''}.`);
  return { groups, notes, unassigned };
}

/** Viết lại danh sách nhóm thành chữ để giáo viên sửa (cùng dạng parseGroups đọc được). */
export function groupsToText(groups: Group[], roster: Student[]): string {
  const byId = new Map(roster.map((s) => [s.id, s]));
  return groups.map((g) => `${g.name}: ${g.memberIds.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}`).join('\n');
}

const clamp10 = (v: number) => Math.min(10, Math.max(0, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Điểm từng học sinh khi chấm theo nhóm: điểm nhóm (thang 10) + điểm cộng/trừ riêng, kẹp 0–10, 1 chữ số thập phân.
 * `groupScore` = điểm thang 10 của nhóm (null nếu nhóm chưa có điểm).
 */
export function memberScores(p: Project, groupScore: (groupId: string) => number | null) {
  const g = groupOfMember(p);
  return rosterOf(p).map((s) => {
    const group = g.get(s.id);
    const base = group ? groupScore(group.id) : null;
    const adjust = p.memberAdjust?.[s.id] || 0;
    return { student: s, group, base, adjust, score: base == null ? null : r1(clamp10(base + adjust)) };
  });
}
