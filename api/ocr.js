import { json, checkAuth, callModel, provider } from './_lib.js';

const SYSTEM = `Bạn chép lại chữ từ ảnh chụp các trang sách giáo khoa / tài liệu tiếng Việt.
- Chép NGUYÊN VĂN, đúng chính tả và dấu tiếng Việt, giữ thứ tự đọc tự nhiên (tiêu đề, đoạn, gạch đầu dòng, bảng).
- Giữ nguyên các tiêu đề như "Bài 1. ...", "Chủ đề ...", "Ghi nhớ", "Em có biết".
- Với hình minh hoạ có nội dung kiến thức (sơ đồ, bảng, ảnh màn hình phần mềm), thêm một dòng ngắn [Hình: mô tả nội dung chính]. Bỏ qua hình trang trí.
- Không thêm lời bình, không tóm tắt.
Trả về JSON: {"pages":[{"page":số_trang,"text":"..."}]} theo đúng thứ tự ảnh.`;

const GROUPS_SYSTEM = `Bạn đọc ảnh chụp danh sách chia nhóm học sinh của giáo viên (viết tay, bảng, ảnh màn hình Excel/Zalo...).
Nhiệm vụ: chép lại thành các dòng, mỗi dòng một nhóm, đúng dạng "Nhóm X: họ tên, họ tên, ...".
- Chép họ tên NGUYÊN VĂN như trong ảnh, đúng dấu tiếng Việt. Nếu ảnh ghi STT hoặc mã học sinh thay cho tên thì chép đúng số/mã đó. Không tự đoán, không thêm tên không có trong ảnh.
- Giữ nguyên tên nhóm như trong ảnh (Nhóm 1, Nhóm 2, Tổ 3, Nhóm Sao Mai...). Thứ tự các nhóm theo thứ tự trong ảnh.
- Ghi chú tách/chuyển nhóm (VD "An, Bình tách ra thành nhóm 5", mũi tên chỉ sang nhóm khác, tên bị gạch đi và viết sang chỗ khác): KHÔNG sửa dòng nhóm cũ, mà thêm một dòng MỚI ở CUỐI cho nhóm đích, VD "Nhóm 5: An, Bình". Nếu ghi chú nói "nhóm mới" mà không có số, đặt số kế tiếp sau số nhóm lớn nhất.
- Tên bị gạch bỏ mà không ghi chuyển đi đâu thì bỏ khỏi nhóm đó và ghi vào "unclear".
- Chữ nào đọc không chắc thì vẫn chép theo cách đọc tốt nhất và nêu ngắn trong "unclear".
Trả về JSON: {"lines":["Nhóm 1: ...", ...], "unclear":["..."]}.`;

export async function POST(request) {
  const denied = checkAuth(request);
  if (denied) return denied;
  const b = await request.json().catch(() => ({}));
  const images = (b.images || []).slice(0, 4);
  const pages = b.pages || images.map((_, i) => i + 1);
  if (!images.length) return json({ error: 'Không có ảnh.' }, 400);
  try {
    if (b.mode === 'groups') {
      if (provider() === 'mock') return json({ lines: ['Nhóm 1: 1, 2, 3', 'Nhóm 2: 4, 5, 6', 'Nhóm 3: 2, 5'], unclear: [], _usage: { input: 1200, output: 200, cost: 0 } });
      const parts = [{ type: 'text', text: `Có ${images.length} ảnh danh sách nhóm của cùng một lớp. Đọc lần lượt, gộp thành một danh sách.` }];
      images.forEach((url) => parts.push({ type: 'image', url }));
      const schema = {
        type: 'object', additionalProperties: false, required: ['lines', 'unclear'],
        properties: { lines: { type: 'array', items: { type: 'string' } }, unclear: { type: 'array', items: { type: 'string' } } },
      };
      return json(await callModel({ route: 'ocr', system: GROUPS_SYSTEM, parts, maxTokens: 3000, schema, schemaName: 'danh_sach_nhom' }));
    }
    if (provider() === 'mock') {
      return json({ pages: pages.map((n) => ({ page: n, text: `Bài ${n}. Nội dung trang ${n} (mô phỏng chép chữ từ ảnh)\nThông tin là những gì đem lại hiểu biết cho con người.` })), _usage: { input: 1500 * images.length, output: 600 * images.length, cost: 0 } });
    }
    const parts = [{ type: 'text', text: `Có ${images.length} ảnh, lần lượt là các trang: ${pages.join(', ')}.` }];
    images.forEach((url, i) => parts.push({ type: 'text', text: `Trang ${pages[i]}:` }, { type: 'image', url }));
    const schema = {
      type: 'object', additionalProperties: false, required: ['pages'],
      properties: { pages: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['page', 'text'], properties: { page: { type: 'number' }, text: { type: 'string' } } } } },
    };
    const out = await callModel({ route: 'ocr', system: SYSTEM, parts, maxTokens: 2500 * images.length, schema, schemaName: 'chep_chu' });
    return json(out);
  } catch (e) {
    return json({ error: String(e.message || e) }, 502);
  }
}
