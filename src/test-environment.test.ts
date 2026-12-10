import { Platform } from 'react-native';

// Smoke test for the test setup itself: v1 is Android-only, so the Jest preset
// must simulate Android. It does not cover any app feature.
describe('test environment', () => {
  it('runs with the Android preset', () => {
    expect(Platform.OS).toBe('android');
  });
});
