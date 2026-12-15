// Chờ ô soạn bình luận: hộp thoại bài mở chậm thì phải chờ, và không lấy nhầm ô của bài nằm sau hộp thoại.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choOSoan } from '../src/lib/bang-tin.mjs';

const TB = '[contenteditable="true"][role="textbox"]';
/** Ô soạn giả. */
const o = (ten) => ({ ten, isVisible: async () => true, getAttribute: async (k) => (k === 'aria-label' ? `Bình luận dưới tên ${ten}` : null), evaluate: async () => '' });
/** Vùng giả (bài / hộp thoại) chứa danh sách ô soạn trả về theo hàm. */
const vung = (dsO) => ({ locator: (sel) => (assert.equal(sel, TB), { count: async () => dsO().length, nth: (i) => dsO()[i] }) });
/** Trang giả: số hộp thoại và ô soạn trong hộp thoại thay đổi theo số lần hỏi. */
function trangGia({ hopThoai, oHopThoai }) {
  let lan = 0;
  const page = {
    locator: (sel) => {
      assert.equal(sel, '[role="dialog"]');
      return { count: async () => hopThoai(lan), last: () => vung(() => oHopThoai(lan)) };
    },
  };
  return { page, buoc: () => lan++ };
}

test('choOSoan: hộp thoại bài mở nhưng ô soạn tải chậm → chờ tới khi có, không lấy ô của bài phía sau', async () => {
  const { page, buoc } = trangGia({ hopThoai: () => 1, oHopThoai: (lan) => (lan >= 3 ? [o('Trang A')] : []) });
  const bai = vung(() => [o('bài phía sau')]);
  const s = await choOSoan(page, bai, 0, { lau: 5000, ngu: async () => buoc() });
  assert.ok(s, 'phải thấy ô soạn');
  assert.match(s.nhan, /Trang A/);
});

test('choOSoan: không có hộp thoại mới → dùng ô soạn ngay trong bài như cũ', async () => {
  const { page, buoc } = trangGia({ hopThoai: () => 0, oHopThoai: () => [] });
  const s = await choOSoan(page, vung(() => [o('Trang A')]), 0, { lau: 5000, ngu: async () => buoc() });
  assert.match(s.nhan, /Trang A/);
});

test('choOSoan: hết thời gian vẫn không có ô → null', async () => {
  let t = 0;
  const { page } = trangGia({ hopThoai: () => 1, oHopThoai: () => [] });
  const s = await choOSoan(page, vung(() => [o('bài phía sau')]), 0, { lau: 3000, ngu: async (ms) => { t += ms; }, gio: () => t });
  assert.equal(s, null);
});
