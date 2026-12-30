import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization tests', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('lists all bookings sorted across owners and returns empty list for unknown owner', async () => {
    const allRes = await server.api('/api/bookings');
    assert.equal(allRes.status, 200);
    assert.ok(allRes.body.length >= 3);
    const owners = new Set(allRes.body.map((b) => b.owner));
    assert.ok(owners.has('Nam'));
    assert.ok(owners.has('Hà'));

    for (let i = 1; i < allRes.body.length; i += 1) {
      const prev = allRes.body[i - 1];
      const curr = allRes.body[i];
      const prevKey = `${prev.date}|${prev.startTime}|${String(prev.id).padStart(10, '0')}`;
      const currKey = `${curr.date}|${curr.startTime}|${String(curr.id).padStart(10, '0')}`;
      assert.ok(prevKey <= currKey, `Expected ${prevKey} <= ${currKey}`);
    }

    const emptyRes = await server.api('/api/bookings?owner=KhongTonTai');
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body, []);
  });

  it('validates weekly repeat bounds and rejects when all weekly slots conflict', async () => {
    for (const badWeeks of [13, 2.5, '3']) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Lặp quá giới hạn',
          date: '2032-03-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks: badWeeks,
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
    }

    for (const date of ['2032-04-05', '2032-04-12']) {
      const blocker = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Hà',
          title: 'Chặn toàn bộ chuỗi',
          date,
          startTime: '14:00',
          endTime: '15:00',
        }),
      });
      assert.equal(blocker.status, 201);
    }

    for (const skipConflicts of [false, true]) {
      const allBlocked = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Chuỗi trùng toàn bộ',
          date: '2032-04-05',
          startTime: '14:00',
          endTime: '15:00',
          repeatWeekly: true,
          weeks: 2,
          skipConflicts,
        }),
      });
      assert.equal(allBlocked.status, 409);
      assert.equal(allBlocked.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
    }
  });

  it('supports POST cancel with empty body and keeps repeat cancel idempotent', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Hủy bằng POST rỗng',
        date: '2032-05-10',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const target = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST rỗng' && b.date === '2032-05-10',
    );
    assert.ok(target);

    const firstCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(firstCancel.status, 200);
    assert.deepEqual(firstCancel.body, {
      ok: true,
      id: target.id,
      status: 'cancelled',
      cancelledIds: [target.id],
    });

    const secondCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(secondCancel.status, 200);
    assert.deepEqual(secondCancel.body, {
      ok: true,
      id: target.id,
      status: 'cancelled',
      cancelledIds: [],
    });
  });

  it('handles scope following on all-past series with 409 and on non-series booking as single cancel', async () => {
    const pastStart = localIsoDate(-14);
    const pastSeries = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Chuỗi hoàn toàn quá khứ',
        date: pastStart,
        startTime: '08:00',
        endTime: '09:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(pastSeries.status, 201);

    const pastOccurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === pastSeries.body.seriesId,
    );
    assert.equal(pastOccurrences.length, 2);

    const pastCancel = await server.api(`/api/bookings/${pastOccurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(pastCancel.status, 409);
    assert.equal(pastCancel.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');

    const singleRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Lịch đơn gọi scope following',
        date: '2032-06-01',
        startTime: '15:00',
        endTime: '16:00',
      }),
    });
    assert.equal(singleRes.status, 201);

    const single = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Lịch đơn gọi scope following' && b.date === '2032-06-01',
    );
    assert.ok(single);
    assert.equal(single.seriesId, null);

    const cancelSingle = await server.api(`/api/bookings/${single.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelSingle.status, 200);
    assert.deepEqual(cancelSingle.body, {
      ok: true,
      id: single.id,
      status: 'cancelled',
      cancelledIds: [single.id],
    });
  });

  it('validates reschedule broken/empty JSON and returns persisted updated slot', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Đổi giờ kiểm tra dữ liệu',
        date: '2032-07-10',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const target = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Đổi giờ kiểm tra dữ liệu' && b.date === '2032-07-10',
    );
    assert.ok(target);

    const brokenJson = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: '{broken',
    });
    assert.equal(brokenJson.status, 400);
    assert.equal(brokenJson.body.error, 'Dữ liệu không hợp lệ');

    const emptyBody = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: '',
    });
    assert.equal(emptyBody.status, 400);
    assert.equal(emptyBody.body.error, 'Giờ kết thúc phải sau giờ bắt đầu');

    const rescheduled = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '11:00', endTime: '12:30'}),
    });
    assert.equal(rescheduled.status, 200);
    assert.deepEqual(rescheduled.body, {
      ok: true,
      id: target.id,
      startTime: '11:00',
      endTime: '12:30',
    });

    const updated = (await server.api('/api/bookings?owner=Nam')).body.find((b) => b.id === target.id);
    assert.equal(updated.startTime, '11:00');
    assert.equal(updated.endTime, '12:30');

    const rooms = (await server.api('/api/rooms?date=2032-07-10')).body;
    const room2 = rooms.find((r) => r.id === 2);
    assert.deepEqual(room2.bookedSlots, [{startTime: '11:00', endTime: '12:30'}]);
  });

  it('returns 404 for unknown booking routes and omits bookedSlots on rooms without date', async () => {
    const deleteBooking = await server.api('/api/bookings/1', {method: 'DELETE'});
    assert.equal(deleteBooking.status, 404);
    assert.deepEqual(deleteBooking.body, {error: 'Không tìm thấy'});

    const nonNumericCancel = await server.api('/api/bookings/abc/cancel', {method: 'PATCH'});
    assert.equal(nonNumericCancel.status, 404);
    assert.deepEqual(nonNumericCancel.body, {error: 'Không tìm thấy'});

    const roomsNoDate = await server.api('/api/rooms');
    assert.equal(roomsNoDate.status, 200);
    assert.equal(roomsNoDate.body.length, 3);
    for (const room of roomsNoDate.body) {
      assert.equal('bookedSlots' in room, false);
    }
  });
});
