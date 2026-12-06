<script setup lang="ts">
// Answer styles shared by the tutor drawer, LessonView and the backend prompts.
export type SankoreLens = 'standard' | 'socratic' | 'deep' | 'diagram' | 'practice';

withDefaults(defineProps<{ size?: number }>(), { size: 28 });
</script>

<template>
  <!-- Sankoré mark: the minaret of the Sankoré mosque in Timbuktu, with the
       wooden beams (toron) that stick out of its mud walls. -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    class="sankore-sigil"
  >
    <path d="M12.5 6.2V4.3H14V6.2H15.25V4.3H16.75V6.2H18V4.3H19.5V6.2Z" fill="currentColor" />
    <path
      fill="currentColor"
      fill-rule="evenodd"
      d="M10.5 29L12.5 6H19.5L21.5 29ZM14.6 29V25.4A1.4 1.4 0 0 1 17.4 25.4V29Z"
    />
    <path
      d="M9.9 11H12.4M9.4 17H11.9M8.9 23H11.4M19.6 11H22.1M20.1 17H22.6M20.6 23H23.1"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
    />
    <path d="M5 29.3H27" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.sankore-sigil {
  display: inline-block;
  flex-shrink: 0;
}
</style>
