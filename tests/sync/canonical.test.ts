import { canonicalJson } from '../../src/sync/canonical';
test('canonicalJson sorts keys recursively and drops undefined', () => {
  expect(canonicalJson({ b: 1, a: { d: 2, c: undefined, b: [{ z: 1, y: 2 }] } })).toBe('{"a":{"b":[{"y":2,"z":1}],"d":2},"b":1}');
});
