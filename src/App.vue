<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import FieldLayout from './field/FieldLayout.vue';
import DefaultLayout from './layouts/DefaultLayout.vue';

// Public pages are places on the field; the app (dashboards, the LMS,
// admin, the application form) keeps its own layout. Nothing renders
// until the first route resolves, so neither layout flashes.
const route = useRoute();
const ready = computed(() => route.matched.length > 0);
const onField = computed(() => !!route.meta.field);
</script>

<template>
  <template v-if="ready">
    <FieldLayout v-if="onField" />
    <DefaultLayout v-else />
  </template>
</template>
