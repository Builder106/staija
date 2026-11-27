<template>
  <!-- STAIJA's mark, drawn in Glaxnimate: three dots of the field and one
       dot with a thread arriving at it. The thread comes to the dot; the
       dot does not move. -->
  <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">
    <path
      d="M44 6 C 36 8, 30 18, 22 24 S 12 32, 16 34"
      fill="none"
      stroke="var(--f-stepup)"
      stroke-width="2.5"
      stroke-linecap="round"
    />
    <circle cx="6" cy="16" r="3" fill="currentColor" opacity="0.45" />
    <circle cx="8" cy="42" r="3" fill="currentColor" opacity="0.45" />
    <circle cx="30" cy="42" r="3" fill="currentColor" opacity="0.45" />
    <circle cx="16" cy="34" r="6.5" fill="currentColor" />
  </svg>
</template>
