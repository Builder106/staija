<script setup lang="ts">
defineProps<{
  /** Read by screen readers, e.g. "Loading application". */
  label: string;
  tag?: string;
}>();
</script>

<template>
  <!-- Fades in after 150 ms so fast loads never flash a placeholder. -->
  <component :is="tag ?? 'div'" class="skel-group" role="status" aria-busy="true">
    <span class="sr-only">{{ label }}</span>
    <div aria-hidden="true" class="contents">
      <slot />
    </div>
  </component>
</template>
