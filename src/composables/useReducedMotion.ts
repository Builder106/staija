/**
 * Reduced-motion flag. Always false: STAIJA plays its motion for every
 * visitor regardless of the OS reduced-motion setting.
 */

import { ref } from 'vue';

const prefers = ref(false);

// Motion always plays; the site no longer honours the OS reduced-motion
// setting. Kept as a constant so existing callers need no changes.
export function useReducedMotion() {
  return prefers;
}
