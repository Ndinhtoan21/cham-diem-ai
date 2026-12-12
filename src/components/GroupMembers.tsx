import type { Project } from '../types';
import type { Updater } from '../App';
import { finalScore } from '../lib/gradebook';
import { memberScores } from '../lib/groups';
import { fmt } from '../lib/util';

/** Bảng điểm từng học sinh khi chấm theo nhóm: điểm nhóm + cộng/trừ riêng = điểm ghi vào sổ. */
export default function GroupMembers({ p, update }: { p: Project; update: Updater }) {
  const rows = memberScores(p, (gid) => finalScore(p, p.results[gid]));
  const noGroup = rows.filter((r) => !r.group);
  const setAdjust = (id: string, raw: string) => {
    const v = Number(raw.replace(',', '.'));
    update((x) => ({ memberAdjust: { ...(x.memberAdjust || {}), [id]: Number.isFinite(v) ? Math.max(-10, Math.min(10, v)) : 0 } }));
  };
  return (
    <section className="card">
      <h2>Điểm từng học sinh (chấm theo nhóm)</h2>
      <p className="muted small">Mỗi em nhận điểm của nhóm (thang 10). Ô “Cộng/trừ” để điều chỉnh riêng một em, VD −2 nếu em không tham gia. Điểm cuối được kẹp trong 0–10 và là điểm ghi vào sổ khi chốt.</p>
      {noGroup.length > 0 && <p className="warn-text small">{noGroup.length} học sinh chưa thuộc nhóm nào nên chưa có điểm: {noGroup.map((r) => r.student.name).join(', ')}.</p>}
      <div className="tbl-wrap">
        <table className="tbl scores">
          <thead>
            <tr><th>STT</th><th className="left">Họ và tên</th><th className="left">Nhóm</th><th>Điểm nhóm</th><th>Cộng/trừ</th><th>Điểm cuối</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.student.id}>
                <td>{r.student.stt}</td>
                <td className="left">{r.student.name}</td>
                <td className="left">{r.group?.name || <span className="muted">—</span>}</td>
                <td>{r.base == null ? <span className="muted small">chưa có</span> : fmt(r.base)}</td>
                <td>
                  <input type="number" step={0.25} style={{ width: 70 }} disabled={p.finalized || !r.group}
                    value={r.adjust || ''} placeholder="0" onChange={(e) => setAdjust(r.student.id, e.target.value)} />
                </td>
                <td className={`total ${r.adjust ? 'edited' : ''}`}>{fmt(r.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
