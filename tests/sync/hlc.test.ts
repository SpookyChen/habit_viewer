import { Clock, compareStamp } from '../../src/sync/hlc';

test('compareStamp orders by t, c, device', () => {
  expect(compareStamp({ t: 1, c: 0, device: 'a' }, { t: 2, c: 0, device: 'a' })).toBeLessThan(0);
  expect(compareStamp({ t: 2, c: 1, device: 'a' }, { t: 2, c: 0, device: 'z' })).toBeGreaterThan(0);
  expect(compareStamp({ t: 2, c: 0, device: 'b' }, { t: 2, c: 0, device: 'a' })).toBeGreaterThan(0);
  expect(compareStamp({ t: 2, c: 0, device: 'a' }, { t: 2, c: 0, device: 'a' })).toBe(0);
});
test('clock is monotonic even if wall clock goes back', () => {
  let wall = 1000;
  const c = new Clock('d1', undefined, () => wall);
  const a = c.now();
  wall = 500;
  const b = c.now();
  expect(compareStamp(b, a)).toBeGreaterThan(0);
});
test('receive moves clock past a remote future stamp', () => {
  const c = new Clock('slow', undefined, () => 100);
  c.receive({ t: 9000, c: 3, device: 'fast' });
  expect(compareStamp(c.now(), { t: 9000, c: 3, device: 'fast' })).toBeGreaterThan(0);
});
test('state round-trips', () => {
  const c = new Clock('d', undefined, () => 50);
  c.now();
  const c2 = new Clock('d', c.state, () => 10);
  expect(compareStamp(c2.now(), { t: 50, c: 0, device: 'd' })).toBeGreaterThan(0);
});
