import { useState } from 'react';
import type { Group, Project } from '../types';
import type { Updater } from '../App';
import { autoGroups, groupUnits, groupsToText, parseGroups } from '../lib/groups';

type Props = { p: Project; update: Updater; onChanged: (proj: Project) => void };

/** Bật/tắt chấm theo nhóm và chia nhóm (dán danh sách hoặc chia tự động theo STT). */
export default function GroupSetup({ p, update, onChanged }: Props) {
  const roster = p.groupMode ? p.members || [] : p.students;
  const [text, setText] = useState(() => (p.groups?.length ? groupsToText(p.groups, roster) : ''));
  const [size, setSize] = useState(4);
  const [notes, setNotes] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  function apply(groups: Group[], on = true) {
    const patch: Partial<Project> = on
      ? { groupMode: true, groups, members: roster, students: groupUnits(groups), memberAdjust: {}, results: {}, submissions: {}, fileMap: {}, unmatchedFiles: [] }
      : { groupMode: false, groups: [], students: roster, members: undefined, memberAdjust: {}, results: {}, submissions: {}, fileMap: {}, unmatchedFiles: [] };
    update(patch);
    onChanged({ ...p, ...patch });
  }

  function toggle(on: boolean) {
    if (on === !!p.groupMode) return;
    if (Object.keys(p.results).length && !confirm('Đổi cách chấm sẽ xóa kết quả chấm hiện có của bài này. Tiếp tục?')) return;
    if (!on) { apply([], false); setNotes([]); setMsg(''); return; }
    const g = autoGroups(roster, size);
    setText(groupsToText(g, roster));
    apply(g);
    setMsg(`Đã tạm chia ${g.length} nhóm theo STT, mỗi nhóm ${size} em. Sửa lại bên dưới nếu lớp chia nhóm khác.`);
  }

  function fromText() {
    const r = parseGroups(text, roster);
    setNotes(r.notes);
    if (!r.groups.length) return setMsg('Chưa nhận ra nhóm nào. Viết mỗi dòng một nhóm, VD: Nhóm 1: Nguyễn Văn An, Trần Thị Bình, Lê Chi');
    if (Object.keys(p.results).length && !confirm('Chia lại nhóm sẽ xóa kết quả chấm hiện có của bài này. Tiếp tục?')) return;
    apply(r.groups);
    setMsg(`Đã nhận ${r.groups.length} nhóm, ${r.groups.reduce((a, g) => a + g.memberIds.length, 0)}/${roster.length} học sinh.`);
  }

  function auto() {
    if (Object.keys(p.results).length && !confirm('Chia lại nhóm sẽ xóa kết quả chấm hiện có của bài này. Tiếp tục?')) return;
    const g = autoGroups(roster, size);
    setText(groupsToText(g, roster));
    setNotes([]);
    apply(g);
    setMsg(`Đã chia ${g.length} nhóm theo STT, mỗi nhóm ${size} em.`);
  }

  const byId = new Map(roster.map((s) => [s.id, s]));
  const disabled = !roster.length;

  return (
    <section className="card">
      <h2>6b. Chấm theo nhóm</h2>
      <label className="inline">
        <input type="checkbox" disabled={disabled} checked={!!p.groupMode} onChange={(e) => toggle(e.target.checked)} />
        Bài làm theo nhóm (mỗi nhóm nộp chung một bài, chấm một lần cho cả nhóm)
      </label>
      {disabled && <p className="muted small">Nhập danh sách lớp trước, rồi mới chia nhóm.</p>}
      {p.groupMode && (
        <>
          <p className="muted small">
            Mỗi thành viên nhận điểm của nhóm. Khi duyệt điểm, bạn có thể cộng hoặc trừ điểm riêng cho từng em (VD em không tham gia).
            Hệ thống chỉ báo cho AI đây là bài nhóm và số thành viên, không gửi họ tên học sinh.
          </p>
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={'Mỗi dòng một nhóm (tên, tên gọi, mã HS hoặc STT):\nNhóm 1: Nguyễn Văn An, Trần Thị Bình, 7\nNhóm 2: Lê Chi, Phạm Dũng\n\nHoặc copy 2 cột “Họ và tên | Nhóm” từ Excel.'} />
          <div className="row">
            <button className="btn primary" onClick={fromText}>Nhận danh sách nhóm</button>
            <span className="muted small">hoặc</span>
            <label className="inline small">chia tự động theo STT, mỗi nhóm
              <input type="number" min={1} max={20} style={{ width: 60 }} value={size} onChange={(e) => setSize(Math.max(1, Number(e.target.value) || 1))} /> em
            </label>
            <button className="btn" onClick={auto}>Chia tự động</button>
          </div>
          {msg && <p className="muted small">{msg}</p>}
          {notes.length > 0 && <ul className="note warn">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          {!!p.groups?.length && (
            <div className="roster-preview">
              {p.groups.map((g) => (
                <span key={g.id} className="chip"><b>{g.name}</b> ({g.memberIds.length}): {g.memberIds.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}</span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
